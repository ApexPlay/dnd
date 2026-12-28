// A shared game: one leader and up to four friends, meeting through a public relay (an MQTT
// broker), so it does not matter what routers they are behind. They meet under a name made from
// an 8 character code, and everything sent is scrambled with a key made from it.
//
// The leader's device holds the real game. A friend sends the move they want; the leader carries
// it out and passes it on, numbered, so everyone plays the same moves in the same order. A friend
// who misses one (the relay promises nothing) asks for the whole game again.
import { subscribe } from './mqtt.js';

const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
export const TIMES = { answer: 15000, beat: 2000, silent: 30000 };
// no 0 or O, 1, I or L: codes get read out and typed by hand
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;
// raised when devices on different versions could no longer play together
export const NET_VERSION = 2;

export function newCode() {
  const limit = 256 - (256 % LETTERS.length); // so every letter is as likely as any other
  let code = '';
  while (code.length < CODE_LENGTH) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < limit) code += LETTERS[n % LETTERS.length];
  }
  return code;
}

/** The code in what was typed or pasted (an invite link will do), or '' if there is none. */
export function readCode(input) {
  const code = input.replace(/^.*#join=/, '').replace(/[\s-]/g, '').toUpperCase();
  return code.length === CODE_LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : '';
}

async function meetingPlace(code) {
  const bytes = (s) => new TextEncoder().encode(s);
  const secret = await crypto.subtle.importKey('raw', bytes(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes('dungeon-hearth'), iterations: 200000 }, secret, 384));
  const name = `dungeonhearth/${[...bits.slice(0, 16)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    leaderTopic: `${name}/leader`,
    friendTopic: `${name}/friends`,
    async lock(note) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes(JSON.stringify(note))));
      let text = '';
      for (const n of [...iv, ...locked]) text += String.fromCharCode(n);
      return btoa(text);
    },
    async unlock(message) {
      const got = Uint8Array.from(atob(message), (c) => c.charCodeAt(0));
      const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: got.slice(0, 12) }, key, got.slice(12));
      return JSON.parse(new TextDecoder().decode(data));
    },
  };
}

/** Sockets to the relays, locking what goes out and unlocking what comes in, all in order. */
function lines(place, inbox, outbox, { onReady, onNote, onDown }, connect) {
  const sockets = new Set();
  let sending = Promise.resolve();
  let reading = Promise.resolve();
  for (const url of RELAYS) {
    const socket = connect(url, inbox, {
      onReady: () => onReady(socket),
      onMessage(message) {
        reading = reading.then(async () => {
          let note;
          try { note = await place.unlock(message); } catch (e) { return; } // not one of ours
          onNote(note, socket);
        });
      },
      onDown() {
        sockets.delete(socket);
        onDown(socket, sockets.size);
      },
    });
    sockets.add(socket);
  }
  return {
    sockets,
    post(note, to = sockets) {
      sending = sending.then(async () => {
        const message = await place.lock(note);
        for (const socket of to) socket.publish(outbox, message);
      });
      return sending;
    },
    close() { sending.then(() => { for (const socket of sockets) socket.close(); }); },
  };
}

/**
 * The leader's side. `seats` is the table (see sim/seats.js); this fills in the human seats as
 * friends arrive. Handlers: onSeats() when anyone comes or goes, onCommand(seat, cmd) for a
 * friend's move, state() giving { started, save } for someone who needs the game, and onFail().
 */
export async function lead({ version, seats, code = newCode(), connect = subscribe, onSeats, onCommand, state, onFail }) {
  const place = await meetingPlace(code);
  const friends = new Map(); // player id -> { seat, socket, heard }
  let closed = false;
  const table = () => seats.map((s) => ({ type: s.type, name: s.name, here: s.type !== 'human' || !!s.here, ...(s.dm && { dm: true }) }));
  const net = lines(place, place.leaderTopic, place.friendTopic, {
    onReady() {},
    onNote(note, socket) { receive(note, socket); },
    onDown(socket, left) { if (!left && !closed) onFail('network'); },
  }, connect);
  const all = () => net.post({ k: 'seats', seats: table(), ...state() });
  const changed = () => { all(); onSeats(); };
  const sendGame = (id, friend) => net.post({ k: 'welcome', to: id, seat: friend.seat, seats: table(), ...state() }, [friend.socket]);

  function receive(note, socket) {
    if (closed || !note || typeof note.from !== 'string') return;
    let friend = friends.get(note.from);
    if (note.k === 'hello') {
      if (note.v !== version) { net.post({ k: 'no', to: note.from, why: 'version' }, [socket]); return; }
      if (!friend) {
        // their old seat if they are coming back, otherwise an empty one
        let seat = seats.findIndex((s) => s.type === 'human' && s.player === note.from);
        if (seat < 0) seat = seats.findIndex((s) => s.type === 'human' && !s.player);
        if (seat < 0 && state().started) seat = seats.findIndex((s) => s.type === 'human' && !s.here);
        if (seat < 0) { net.post({ k: 'no', to: note.from, why: 'full' }, [socket]); return; }
        for (const [id, f] of friends) if (f.seat === seat) friends.delete(id);
        friend = { seat, socket, heard: performance.now() };
        friends.set(note.from, friend);
        Object.assign(seats[seat], { player: note.from, here: true, name: String(note.name || '').slice(0, 16) || `Player ${seat + 1}` });
        sendGame(note.from, friend);
        changed();
      } else sendGame(note.from, friend); // they did not hear us the first time
      return;
    }
    if (!friend) return;
    friend.heard = performance.now();
    if (note.k === 'cmd' && note.c) onCommand(friend.seat, note.c);
    else if (note.k === 'sync') sendGame(note.from, friend);
    else if (note.k === 'bye') drop(note.from);
  }
  function drop(id) {
    const friend = friends.get(id);
    if (!friend) return;
    friends.delete(id);
    seats[friend.seat].here = false;
    // before the game starts the seat is free again for anyone with the code
    if (!state().started) Object.assign(seats[friend.seat], { player: undefined, name: '' });
    changed();
  }
  const beat = setInterval(() => {
    for (const [id, f] of friends) if (performance.now() - f.heard > TIMES.silent) drop(id);
    const { started, save } = state();
    net.post({ k: 'beat', started, n: started ? save.commands.length : 0 });
  }, TIMES.beat);

  return {
    code,
    /** Passes on a move the leader has carried out; `n` is how many came before it. */
    pass(n, cmd) { net.post({ k: 'cmd', n, c: cmd }); },
    /** The table or the game itself has changed (it has started, say). */
    refresh: all,
    close() {
      if (closed) return;
      closed = true;
      clearInterval(beat);
      net.post({ k: 'bye' });
      net.close();
    },
  };
}

/**
 * A friend's side. `player` is this device's own id, so a seat can be taken up again.
 * Handlers: onState({ seat, seats, started, save }), onCommand(n, cmd) returning false if a move
 * was missed, onSeats({ seats, started, save }) and onClose(why):
 * 'none', 'full', 'version', 'network' or 'ended'.
 */
export async function join({ version, code, name, player = newCode(), connect = subscribe, onState, onSeats, onCommand, onClose }) {
  const place = await meetingPlace(code);
  let relay = null;
  let closed = false;
  let heard = performance.now();
  let asked = 0;
  let beat = 0;
  const hello = { k: 'hello', v: version, from: player, name };
  const net = lines(place, place.friendTopic, place.leaderTopic, {
    onReady(socket) { if (!relay) net.post(hello, [socket]); },
    onNote(note, socket) { receive(note, socket); },
    onDown(socket, left) { if (socket === relay || !left) finish('network'); },
  }, connect);
  const wait = setTimeout(() => finish('none'), TIMES.answer);
  const post = (note) => { if (relay && !closed) net.post({ ...note, from: player }, [relay]); };
  const sync = () => {
    if (performance.now() - asked < TIMES.beat) return;
    asked = performance.now();
    post({ k: 'sync' });
  };
  function finish(why) {
    if (closed) return;
    closed = true;
    clearInterval(beat);
    clearTimeout(wait);
    if (why === 'left' && relay) net.post({ k: 'bye', from: player }, [relay]);
    net.close();
    if (why !== 'left') onClose(why);
  }
  function receive(note, socket) {
    if (closed || !note) return;
    if (note.to && note.to !== player) return;
    if (!relay) {
      if (note.k === 'no') finish(note.why);
      if (note.k !== 'welcome') return;
      relay = socket;
      clearTimeout(wait);
      for (const other of net.sockets) if (other !== socket) { other.close(); net.sockets.delete(other); }
      beat = setInterval(() => {
        post({ k: 'beat' });
        if (performance.now() - heard > TIMES.silent) finish('network');
      }, TIMES.beat);
    } else if (socket !== relay) return;
    heard = performance.now();
    if (note.k === 'welcome') onState(note);
    else if (note.k === 'seats') onSeats(note);
    else if (note.k === 'cmd') { if (!onCommand(note.n, note.c)) sync(); }
    else if (note.k === 'beat') { if (note.started && !onCommand(note.n, null)) sync(); }
    else if (note.k === 'bye') finish('ended');
    else if (note.k === 'no') finish(note.why);
  }
  return {
    send(cmd) { post({ k: 'cmd', c: cmd }); },
    sync,
    close() { finish('left'); },
  };
}

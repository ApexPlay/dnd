// The battle floor: a small grid where a square counts the same in every direction.
export const W = 10;
export const H = 8;
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

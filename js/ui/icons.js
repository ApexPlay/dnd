// Small class pictures, drawn as SVG so they stay sharp at any size.
const PATHS = {
  fighter: '<path d="M19 3l2 2-9.5 9.5-2-2zM6.5 11.5l6 6-1.5 1.5-2-2-3 3-2-2 3-3-2-2z"/>', // sword
  wizard: '<path d="M4 18.5L13 9.5l1.5 1.5-9 9zM17 2l1.4 3.6L22 7l-3.6 1.4L17 12l-1.4-3.6L12 7l3.6-1.4z"/>', // staff and spark
  cleric: '<path transform="rotate(45 12 12)" d="M12 0l2 3 4-.5-1.5 3.5 2.5 2.5-4 1.5-1 1.5h-4l-1-1.5-4-1.5L7.5 6 6 2.5l4 .5zM10.8 11.5h2.4V21h-2.4zM10 21h4v2.5h-4z"/>', // mace
  rogue: '<path transform="rotate(45 12 12)" d="M12 0l3 5v9.500H9V5zM5.500 14.500h13V17h-13zM10.700 17h2.600v4h-2.600zM12 20.500a1.800 1.800 0 110 3.600 1.800 1.800 0 010-3.600z"/>', // dagger
  ranger: '<path d="M7 2c8 2 12 6 12 10s-4 8-12 10v-2c6-2 10-5 10-8S13 6 7 4zM7 3h1.400v18H7zM3 11h11v-2.500l4 3.500-4 3.500V13H3z"/>', // bow
};

export const classIcon = (cls, color = '#10151f') => `<svg viewBox="0 0 24 24" fill="${color}" aria-hidden="true">${PATHS[cls]}</svg>`;

import { withBase } from '@/lib/paths';

export const UI_ICON_COLS = 15;
export const UI_ICON_ROWS = 5;

const ICON_COORDS = {
  // Row 0: Literary, navigation & competitive
  'diwan-mark': [0, 0],
  'open-book': [1, 0],
  quill: [2, 0],
  'books-stack': [3, 0],
  scroll: [4, 0],
  arch: [5, 0],
  trophy: [6, 0],
  medal: [7, 0],
  crown: [8, 0],
  swords: [9, 0],
  shield: [10, 0],
  lightning: [11, 0],
  flame: [12, 0],

  // Row 1: Favorites & common actions
  bookmark: [0, 1],
  'bookmark-star': [1, 1],
  'heart-outline': [2, 1],
  'heart-filled': [3, 1],
  'star-outline': [4, 1],
  'star-filled': [5, 1],
  share: [6, 1],
  copy: [7, 1],
  external: [8, 1],
  search: [9, 1],
  sliders: [10, 1],
  gear: [11, 1],
  bell: [12, 1],
  'bell-dot': [13, 1],
  'user-circle': [14, 1],

  // Row 2: Reading controls & audio
  'font-minus': [0, 2],
  'font-plus': [1, 2],
  typography: [2, 2],
  sun: [3, 2],
  moon: [4, 2],
  contrast: [5, 2],
  list: [6, 2],
  'bullet-list': [7, 2],
  grid: [8, 2],
  image: [9, 2],
  play: [10, 2],
  waveform: [11, 2],
  headphones: [12, 2],
  'volume-mute': [13, 2],
  volume: [14, 2],

  // Row 3: Collections & library management
  'folder-star': [0, 3],
  layers: [1, 3],
  'folder-heart': [2, 3],
  'folder-user': [3, 3],
  'books-shelf': [4, 3],
  'book-heart': [5, 3],
  'user-heart': [6, 3],
  'doc-heart': [7, 3],
  trash: [8, 3],
  refresh: [9, 3],
  download: [10, 3],
  upload: [11, 3],
  funnel: [12, 3],
  calendar: [13, 3],
  clock: [14, 3],

  // Row 4: Competitive stats & misc UI
  gamepad: [0, 4],
  users: [1, 4],
  'user-plus': [2, 4],
  flags: [3, 4],
  target: [4, 4],
  podium: [5, 4],
  'laurel-star': [6, 4],
  'bar-chart': [7, 4],
  'trend-graph': [8, 4],
  'check-shield': [9, 4],
  info: [10, 4],
  question: [11, 4],
  'chevron-up': [12, 4],
  'chevron-down': [13, 4],
  fullscreen: [14, 4],
} as const;

export type UiIconName = keyof typeof ICON_COORDS;

export const UI_ICON_NAMES = Object.keys(ICON_COORDS) as UiIconName[];

export function uiIconSpriteStyle(name: UiIconName): {
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
} {
  const [col, row] = ICON_COORDS[name];
  const xPct = (col / (UI_ICON_COLS - 1)) * 100;
  const yPct = (row / (UI_ICON_ROWS - 1)) * 100;
  return {
    backgroundImage: `url('${withBase('/brand/ui-icons.png')}')`,
    backgroundSize: `${UI_ICON_COLS * 100}% ${UI_ICON_ROWS * 100}%`,
    backgroundPosition: `${Number(xPct.toFixed(4))}% ${Number(yPct.toFixed(4))}%`,
  };
}

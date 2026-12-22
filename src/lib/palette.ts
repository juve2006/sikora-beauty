// The storefront's colours from the four the owner picks in «Кольори сайту» (tasks site-colours,
// shelf-colours): the main colour, the background, the shelf and the highlight. Every other token —
// text, cards, borders, the hover tint, the whole dark theme, the header's ground and the strip over
// it — is mixed from them; the store's own four give src/app/[locale]/globals.css. Pure: the admin's
// preview runs it in the browser, the global's check and the storefront on the server.

export const STORE_COLOURS = {
  primary: '#4b1d3f',
  background: '#faf7fb',
  shelf: '#b9a0de',
  highlight: '#f7a8bd',
} as const;

export const HEX_COLOUR = /^#[0-9a-f]{6}$/;

// The red of errors is the store's, not the owner's: it stays as globals.css has it, and her colours
// are checked against it.
const ERROR = { light: '#b42318', dark: '#f97066' } as const;

type Rgb = [number, number, number];
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

const rgb = (hex: string): Rgb => {
  if (!HEX_COLOUR.test(hex)) throw new Error(`not a colour: ${hex}`);
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
};

const hex = (colour: Rgb) =>
  `#${colour.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;

// `share` of `to`, the rest of `from`, channel by channel in sRGB.
const mix = (from: Rgb, to: Rgb, share: number) =>
  hex(
    from.map((channel, at) =>
      Math.round(channel * (1 - share) + to[at] * share),
    ) as Rgb,
  );

export type Colours = Record<keyof typeof STORE_COLOURS, string>;
export type Tokens = Record<string, string>;
export type Palette = {
  light: Tokens;
  dark: Tokens;
  mainGround: Tokens;
  topBar: Tokens;
};

export function palette(colours: Colours): Palette {
  const main = rgb(colours.primary);
  const page = rgb(colours.background);
  const shelf = rgb(colours.shelf);
  const highlight = rgb(colours.highlight);
  const text = mix(BLACK, main, 0.5);
  const card = mix(page, WHITE, 0.54);
  const pale = mix(page, main, 0.09);
  const light = {
    background: hex(page),
    foreground: text,
    card,
    'card-foreground': text,
    popover: card,
    'popover-foreground': text,
    primary: hex(main),
    'primary-foreground': hex(page),
    secondary: pale,
    'secondary-foreground': text,
    muted: pale,
    'muted-foreground': hex(main),
    accent: mix(page, main, 0.1),
    'accent-foreground': mix(BLACK, main, 0.71),
    border: mix(page, BLACK, 0.12),
    input: mix(page, main, 0.27),
    ring: hex(main),
    destructive: ERROR.light,
    // What products stand on; a block takes a lighter shade as a share over the page (bg-shelf/45).
    shelf: hex(shelf),
    'shelf-foreground': text,
    // The same at night, so the dark theme has no value of its own.
    highlight: hex(highlight),
    'highlight-foreground': text,
  };
  const nightText = mix(page, main, 0.07);
  const nightCard = mix(BLACK, main, 0.34);
  const nightMain = mix(page, main, 0.4);
  const nightPale = mix(BLACK, main, 0.43);
  const dark = {
    background: mix(BLACK, main, 0.25),
    foreground: nightText,
    card: nightCard,
    'card-foreground': nightText,
    popover: nightCard,
    'popover-foreground': nightText,
    primary: nightMain,
    'primary-foreground': mix(BLACK, main, 0.3),
    secondary: nightPale,
    'secondary-foreground': nightText,
    muted: nightPale,
    'muted-foreground': mix(page, main, 0.49),
    accent: mix(BLACK, main, 0.51),
    'accent-foreground': mix(page, main, 0.12),
    border: mix(BLACK, main, 0.54),
    input: mix(BLACK, main, 0.65),
    ring: nightMain,
    destructive: ERROR.dark,
    shelf: mix(BLACK, shelf, 0.4),
    'shelf-foreground': nightText,
  };
  // The main colour as a ground with the background's text, in both themes: the header, its menu's
  // panels, the footer and the skin type's question.
  const mainGround = {
    background: hex(main),
    foreground: hex(page),
    popover: hex(main),
    'popover-foreground': hex(page),
    muted: mix(BLACK, main, 0.7),
    'muted-foreground': hex(page),
    primary: hex(page),
    'primary-foreground': hex(main),
    accent: hex(page),
    'accent-foreground': hex(main),
    border: mix(page, main, 0.8),
    ring: hex(page),
  };
  // The strip over the header: the highlight with the light theme's text, in both themes.
  const stripHover = mix(highlight, main, 0.12);
  const topBar = {
    background: hex(highlight),
    foreground: text,
    muted: stripHover,
    'muted-foreground': text,
    primary: hex(main),
    'primary-foreground': hex(page),
    accent: hex(main),
    'accent-foreground': hex(page),
    border: stripHover,
    ring: hex(main),
  };
  return { light, dark, mainGround, topBar };
}

// WCAG 2's contrast ratio, 1 to 21.
export function contrast(a: string, b: string) {
  const luminance = (colour: string) => {
    const [r, g, b] = rgb(colour).map((channel) => {
      const value = channel / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

// WCAG AA for ordinary text.
export const READABLE = 4.5;

const PAIRS = [
  ['Текст на фоні', 'foreground', 'background'],
  ['Текст на картках', 'card-foreground', 'card'],
  ['Текст на кнопках', 'primary-foreground', 'primary'],
  ['Другорядний текст', 'muted-foreground', 'background'],
  ['Другорядний текст на блідому тлі', 'muted-foreground', 'muted'],
  ['Текст при наведенні', 'accent-foreground', 'accent'],
  ['Текст помилок', 'destructive', 'background'],
  ['Текст помилок на картках', 'destructive', 'card'],
] as const;

// The shares of the shelf over the page a block may take (bg-shelf/45): a block with another one adds
// it here. Each is checked, as a shade of two colours can be darker than both.
const SHADES = [1, 0.8, 0.6, 0.45, 0.4, 0.2];

// The shade of the shelf its text reads worst on.
const hardestShade = (tokens: Tokens) =>
  SHADES.map((share) => mix(rgb(tokens.background), rgb(tokens.shelf), share))
    .sort(
      (a, b) =>
        contrast(tokens['shelf-foreground'], a) -
        contrast(tokens['shelf-foreground'], b),
    )
    .at(0)!;

// What the owner would find hard to read, in her words: empty when every pair is AA in both themes,
// on the highlight, in the header and on the strip.
export function illegible({ light, dark, mainGround, topBar }: Palette) {
  const ratio = (value: number) =>
    String(Math.floor(value * 10) / 10).replace('.', ',');
  const check = (label: string, text: string, under: string) => {
    const value = contrast(text, under);
    return value < READABLE
      ? [
          `${label} погано читається: ${ratio(value)} : 1, потрібно щонайменше 4,5 : 1`,
        ]
      : [];
  };
  return [
    ...PAIRS.flatMap(([label, text, under]) =>
      check(label, light[text], light[under]),
    ),
    ...PAIRS.flatMap(([label, text, under]) =>
      check(`${label} у темній темі`, dark[text], dark[under]),
    ),
    ...check(
      'Текст на полицях',
      light['shelf-foreground'],
      hardestShade(light),
    ),
    ...check(
      'Текст на полицях у темній темі',
      dark['shelf-foreground'],
      hardestShade(dark),
    ),
    ...check(
      'Текст на акценті',
      light['highlight-foreground'],
      light.highlight,
    ),
    ...check(
      'Текст шапки й підвалу при наведенні',
      mainGround['muted-foreground'],
      mainGround.muted,
    ),
    ...check(
      'Текст верхньої смуги при наведенні',
      topBar['muted-foreground'],
      topBar.muted,
    ),
  ];
}

// The rules that put a palette over globals.css. One selector each, more specific than its block
// there (`:root`, `.dark`, `.main-ground`, `.top-bar`), so the order of the stylesheets does not
// matter; the dark block comes after the light one, which it overrides on `html.dark`.
export function paletteCss({ light, dark, mainGround, topBar }: Palette) {
  const block = (selector: string, tokens: Tokens) =>
    `${selector}{${Object.entries(tokens)
      .map(([name, value]) => `--${name}:${value};`)
      .join('')}}`;
  return [
    block('html:root', light),
    block('html.dark', dark),
    block('html .main-ground', mainGround),
    block('html .top-bar', topBar),
  ].join('');
}

// The owner's saved colours, any of them possibly empty, over the store's own.
export const withStoreColours = (saved: {
  [name in keyof Colours]?: string | null;
}): Colours => ({
  primary: saved.primary || STORE_COLOURS.primary,
  background: saved.background || STORE_COLOURS.background,
  shelf: saved.shelf || STORE_COLOURS.shelf,
  highlight: saved.highlight || STORE_COLOURS.highlight,
});

import { readFileSync } from 'node:fs';
import type { TextField } from 'payload';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SiteColours } from '@/globals/site-colours';
import { getSiteColoursCss } from '@/lib/actions/site-colours.actions';
import {
  contrast,
  illegible,
  palette,
  paletteCss,
  STORE_COLOURS,
  withStoreColours,
} from '@/lib/palette';

// The storefront's colours from the owner's four (tasks site-colours, shelf-colours): what they mix
// into, what the save refuses and what the storefront is given.

vi.mock('server-only', () => ({}));
vi.mock('@payload-config', () => ({ default: {} }));

const payload = { findGlobal: vi.fn() };
vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => payload,
}));

afterEach(() => vi.resetAllMocks());

// The store's own colours, as globals.css holds them.
const css = readFileSync('src/app/[locale]/globals.css', 'utf8');
const block = (selector: string) =>
  Object.fromEntries(
    [
      ...css
        .slice(css.indexOf(`${selector} {`))
        .split('}')[0]
        .matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g),
    ].map(([, name, value]) => [name, value]),
  );

describe('palette', () => {
  const mixed = palette(STORE_COLOURS);

  it.each([
    [':root', mixed.light],
    ['.dark', mixed.dark],
    ['.main-ground', mixed.mainGround],
    ['.top-bar', mixed.topBar],
  ])('gives globals.css’s %s from the store’s colours', (selector, tokens) => {
    expect(block(selector)).toEqual(tokens);
  });

  it('keeps the approved colours exactly where the mock-up has them', () => {
    expect(mixed.light.background).toBe('#faf7fb');
    expect(mixed.light.primary).toBe('#4b1d3f');
    expect(mixed.mainGround.background).toBe('#4b1d3f');
    expect(mixed.mainGround.foreground).toBe('#faf7fb');
    expect(mixed.topBar.background).toBe('#f7a8bd');
  });

  it('refuses anything but a colour, so nothing else reaches the CSS', () => {
    expect(() =>
      palette(withStoreColours({ primary: 'red;}body{display:none' })),
    ).toThrow();
    expect(() =>
      palette(withStoreColours({ background: '#F5F1E8' })),
    ).toThrow();
    expect(() => palette(withStoreColours({ shelf: 'lavender' }))).toThrow();
    expect(() => palette(withStoreColours({ highlight: 'pink' }))).toThrow();
  });

  it('keeps the shelf and the highlight as picked, the shelf darker at night', () => {
    const { light, dark } = palette({
      primary: '#4b1d3f',
      background: '#faf7fb',
      shelf: '#b9a0de',
      highlight: '#f7a8bd',
    });
    expect(light.shelf).toBe('#b9a0de');
    expect(light.highlight).toBe('#f7a8bd');
    expect(dark.shelf).toBe('#4a4059');
    // The same button by day and at night: the light block's stands.
    expect(dark).not.toHaveProperty('highlight');
  });
});

describe('contrast', () => {
  it('is WCAG’s ratio', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#4b1d3f', '#faf7fb')).toBeCloseTo(12.8, 1);
  });
});

describe('illegible', () => {
  it('finds nothing in the store’s own colours, nor in the olive she had before', () => {
    expect(illegible(palette(STORE_COLOURS))).toEqual([]);
    expect(
      illegible(
        palette(
          withStoreColours({ primary: '#596653', background: '#f5f1e8' }),
        ),
      ),
    ).toEqual([]);
  });

  it('names what is hard to read, with its ratio', () => {
    const problems = illegible(
      palette(withStoreColours({ primary: '#a8b89c' })),
    );
    expect(problems).toContain(
      'Текст на кнопках погано читається: 1,9 : 1, потрібно щонайменше 4,5 : 1',
    );
    // The header's and the footer's own ground, under the pointer.
    expect(problems).toContain(
      'Текст шапки й підвалу при наведенні погано читається: 3,8 : 1, потрібно щонайменше 4,5 : 1',
    );
  });

  // The store's error red stays; a page it cannot be read on is refused (architecture review, F1).
  it('checks the error text against the owner’s colours', () => {
    expect(
      illegible(
        palette(
          withStoreColours({ primary: '#3b4537', background: '#d8d0c0' }),
        ),
      ),
    ).toEqual([
      'Текст помилок погано читається: 4,2 : 1, потрібно щонайменше 4,5 : 1',
    ]);
  });

  it('catches the dark theme too', () => {
    expect(
      illegible(palette(withStoreColours({ background: '#3a3a3a' }))).some(
        (each) => each.endsWith('4,5 : 1') && each.includes('у темній темі'),
      ),
    ).toBe(true);
  });
});

describe('text on the shelf and the highlight', () => {
  it('is refused when it would be hard to read, on the shelf in either theme', () => {
    expect(illegible(palette(withStoreColours({ shelf: '#6b5a80' })))).toEqual([
      expect.stringMatching(/^Текст на полицях погано читається/),
    ]);
    expect(
      illegible(
        palette(withStoreColours({ background: '#d9d9d9', shelf: '#ffffff' })),
      ),
    ).toContainEqual(
      expect.stringMatching(/^Текст на полицях у темній темі погано читається/),
    );
    expect(
      illegible(palette(withStoreColours({ highlight: '#803050' }))),
    ).toEqual([
      expect.stringMatching(/^Текст на акценті погано читається/),
      expect.stringMatching(/^Текст верхньої смуги при наведенні/),
    ]);
  });

  // A shade between two colours can be darker than both: the text is read on this page and on this
  // shelf (4,6 : 1), but not on the shelf's 60% over the page (architecture review, F1).
  it('is refused when only a shade of the shelf would make it hard to read', () => {
    expect(
      illegible(
        palette(
          withStoreColours({
            primary: '#7a3b4f',
            background: '#00ff00',
            shelf: '#ff00f0',
          }),
        ),
      ),
    ).toContain(
      'Текст на полицях погано читається: 3,2 : 1, потрібно щонайменше 4,5 : 1',
    );
  });
});

describe('paletteCss', () => {
  it('is four blocks of colour tokens, more specific than globals.css’s', () => {
    expect(paletteCss(palette(STORE_COLOURS))).toMatch(
      /^html:root\{(--[a-z-]+:#[0-9a-f]{6};)+\}html\.dark\{(--[a-z-]+:#[0-9a-f]{6};)+\}html \.main-ground\{(--[a-z-]+:#[0-9a-f]{6};)+\}html \.top-bar\{(--[a-z-]+:#[0-9a-f]{6};)+\}$/,
    );
  });
});

describe('withStoreColours', () => {
  it('fills an empty colour with the store’s own', () => {
    expect(withStoreColours({ primary: null, background: '#ffffff' })).toEqual({
      primary: '#4b1d3f',
      background: '#ffffff',
      shelf: '#b9a0de',
      highlight: '#f7a8bd',
    });
  });
});

describe('«Кольори сайту»', () => {
  const field = (name: string) =>
    SiteColours.fields.find(
      (each) => 'name' in each && each.name === name,
    ) as TextField;
  const validate = (name: string, value: unknown, siblingData = {}) =>
    field(name).validate!(value as never, { siblingData } as never);

  it('stores what is typed trimmed and in lower case, an empty field as none', () => {
    const normalise = field('primary').hooks!.beforeValidate![0];
    expect(normalise({ value: ' #A8B89C ' } as never)).toBe('#a8b89c');
    expect(normalise({ value: '' } as never)).toBeNull();
  });

  it('accepts the store’s colours and an empty field', () => {
    expect(validate('primary', '#4b1d3f', { background: '#faf7fb' })).toBe(
      true,
    );
    expect(validate('primary', null)).toBe(true);
    expect(validate('background', null)).toBe(true);
  });

  it('refuses what is not a colour', () => {
    for (const name of ['primary', 'background', 'shelf', 'highlight'])
      expect(validate(name, 'olive')).toBe(
        'Вкажіть колір як #4b1d3f: решітка й шість знаків 0–9, a–f',
      );
  });

  it('refuses colours whose text would be hard to read, naming it', () => {
    expect(validate('primary', '#a8b89c')).toMatch(
      /^Текст на кнопках погано читається: 1,9 : 1/,
    );
    // The background alone changed: the check on the main colour still sees it.
    expect(validate('primary', null, { background: '#3a3a3a' })).toMatch(
      /у темній темі/,
    );
    expect(validate('primary', null, { shelf: '#6b5a80' })).toMatch(
      /^Текст на полицях/,
    );
    expect(validate('primary', null, { highlight: '#803050' })).toMatch(
      /^Текст на акценті/,
    );
    // Another field's own error, not this one's.
    expect(validate('primary', null, { shelf: 'lavender' })).toBe(true);
  });
});

describe('getSiteColoursCss', () => {
  it('gives nothing while the owner has set no colour', async () => {
    payload.findGlobal.mockResolvedValue({ primary: null, background: null });
    expect(await getSiteColoursCss()).toBeNull();
    expect(payload.findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'site-colours', overrideAccess: false }),
    );
  });

  it('mixes one colour with the store’s other', async () => {
    payload.findGlobal.mockResolvedValue({
      primary: '#7a3b4f',
      background: null,
    });
    const css = await getSiteColoursCss();
    expect(css).toContain('html:root{--background:#faf7fb;');
    expect(css).toContain('--primary:#7a3b4f;');
  });

  it.each(['shelf', 'highlight'])(
    'gives the CSS when only the %s is set',
    async (name) => {
      payload.findGlobal.mockResolvedValue({ [name]: '#c9b8e6' });
      expect(await getSiteColoursCss()).toContain(`--${name}:#c9b8e6;`);
    },
  );

  it('keeps the store’s colours when the global cannot be read or holds no colour', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    payload.findGlobal.mockRejectedValue(new Error('relation does not exist'));
    expect(await getSiteColoursCss()).toBeNull();
    payload.findGlobal.mockResolvedValue({ primary: 'red', background: null });
    expect(await getSiteColoursCss()).toBeNull();
    expect(log).toHaveBeenCalledWith(
      'Site colours:',
      'relation does not exist',
    );
    expect(log).toHaveBeenCalledTimes(2);
  });
});

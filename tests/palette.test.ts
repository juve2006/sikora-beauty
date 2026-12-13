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

// The storefront's colours from the owner's two (task site-colours): what they mix into, what the
// save refuses and what the storefront is given.

vi.mock('server-only', () => ({}));
vi.mock('@payload-config', () => ({ default: {} }));

const payload = { findGlobal: vi.fn() };
vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => payload,
}));

afterEach(() => vi.resetAllMocks());

// The hand-made palette, as globals.css holds it.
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
const channels = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

describe('palette', () => {
  const mixed = palette(STORE_COLOURS);

  it.each([
    [':root', mixed.light],
    ['.dark', mixed.dark],
    ['.top-bar', mixed.topBar],
  ])(
    'gives back globals.css’s %s from the olive and the cream, within 7 of 255',
    (selector, tokens) => {
      const handMade = block(selector);
      const names = Object.keys(handMade);
      expect(names.length).toBeGreaterThan(9);
      for (const name of names) {
        const off = channels(tokens[name]).map((channel, at) =>
          Math.abs(channel - channels(handMade[name])[at]),
        );
        expect(Math.max(...off), name).toBeLessThanOrEqual(7);
      }
    },
  );

  it('keeps the client’s two codes exactly where she placed them', () => {
    expect(mixed.light.background).toBe('#f5f1e8');
    expect(mixed.light.primary).toBe('#596653');
    expect(mixed.topBar.background).toBe('#596653');
    expect(mixed.topBar.foreground).toBe('#f5f1e8');
  });

  it('refuses anything but a colour, so nothing else reaches the CSS', () => {
    expect(() =>
      palette({ primary: 'red;}body{display:none', background: '#ffffff' }),
    ).toThrow();
    expect(() =>
      palette({ primary: '#596653', background: '#F5F1E8' }),
    ).toThrow();
  });
});

describe('contrast', () => {
  it('is WCAG’s ratio', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#596653', '#f5f1e8')).toBeCloseTo(5.4, 1);
  });
});

describe('illegible', () => {
  it('finds nothing in the store’s own colours', () => {
    expect(illegible(palette(STORE_COLOURS))).toEqual([]);
  });

  it('names what is hard to read, with its ratio', () => {
    const problems = illegible(
      palette({ primary: '#a8b89c', background: '#f5f1e8' }),
    );
    expect(problems).toContain(
      'Текст на кнопках погано читається: 1,8 : 1, потрібно щонайменше 4,5 : 1',
    );
  });

  // The store's error red stays; a page it cannot be read on is refused (architecture review, F1).
  it('checks the error text against the owner’s colours', () => {
    expect(
      illegible(palette({ primary: '#3b4537', background: '#d8d0c0' })),
    ).toEqual([
      'Текст помилок погано читається: 4,2 : 1, потрібно щонайменше 4,5 : 1',
    ]);
  });

  it('catches the dark theme too', () => {
    expect(
      illegible(palette({ primary: '#596653', background: '#3a3a3a' })).some(
        (each) => each.endsWith('4,5 : 1') && each.includes('у темній темі'),
      ),
    ).toBe(true);
  });
});

describe('paletteCss', () => {
  it('is three blocks of colour tokens, more specific than globals.css’s', () => {
    expect(paletteCss(palette(STORE_COLOURS))).toMatch(
      /^html:root\{(--[a-z-]+:#[0-9a-f]{6};)+\}html\.dark\{(--[a-z-]+:#[0-9a-f]{6};)+\}html \.top-bar\{(--[a-z-]+:#[0-9a-f]{6};)+\}$/,
    );
  });
});

describe('withStoreColours', () => {
  it('fills an empty colour with the store’s own', () => {
    expect(withStoreColours({ primary: null, background: '#ffffff' })).toEqual({
      primary: '#596653',
      background: '#ffffff',
    });
  });
});

describe('«Кольори сайту»', () => {
  const field = (name: string) =>
    SiteColours.fields.find(
      (each) => 'name' in each && each.name === name,
    ) as TextField;
  const validate = (name: string, value: unknown, background?: string) =>
    field(name).validate!(
      value as never,
      {
        siblingData: { background },
      } as never,
    );

  it('stores what is typed trimmed and in lower case, an empty field as none', () => {
    const normalise = field('primary').hooks!.beforeValidate![0];
    expect(normalise({ value: ' #A8B89C ' } as never)).toBe('#a8b89c');
    expect(normalise({ value: '' } as never)).toBeNull();
  });

  it('accepts the store’s colours and an empty field', () => {
    expect(validate('primary', '#596653', '#f5f1e8')).toBe(true);
    expect(validate('primary', null)).toBe(true);
    expect(validate('background', null)).toBe(true);
  });

  it('refuses what is not a colour', () => {
    for (const name of ['primary', 'background'])
      expect(validate(name, 'olive')).toBe(
        'Вкажіть колір як #596653: решітка й шість знаків 0–9, a–f',
      );
  });

  it('refuses colours whose text would be hard to read, naming it', () => {
    expect(validate('primary', '#a8b89c', '#f5f1e8')).toMatch(
      /^Текст на кнопках погано читається: 1,8 : 1/,
    );
    // The background alone changed: the check on the main colour still sees it.
    expect(validate('primary', null, '#3a3a3a')).toMatch(/у темній темі/);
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
    expect(css).toContain('html:root{--background:#f5f1e8;');
    expect(css).toContain('--primary:#7a3b4f;');
  });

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

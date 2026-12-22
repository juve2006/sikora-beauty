import 'server-only';

import config from '@payload-config';
import { getPayload } from 'payload';

import {
  type Colours,
  palette,
  paletteCss,
  STORE_COLOURS,
  withStoreColours,
} from '@/lib/palette';
import { whatFailed } from '@/lib/utils';

const COLOURS = Object.keys(STORE_COLOURS) as (keyof Colours)[];

// The palette mixed from the owner's colours, or nothing while she has set none. Colours are never
// worth a broken page: with no database (`next build` in CI), a Preview on Production's database
// before the migration, or a stored value that is not a colour, the store keeps its own, and the log
// says why.
const savedPalette = async () => {
  try {
    const payload = await getPayload({ config });
    const saved = await payload.findGlobal({
      slug: 'site-colours',
      depth: 0,
      overrideAccess: false,
    });
    if (!COLOURS.some((name) => saved[name])) return null;
    return palette(withStoreColours(saved));
  } catch (error) {
    console.error('Site colours:', whatFailed(error));
    return null;
  }
};

// The CSS that puts the owner's colours over globals.css, or nothing while she has set none.
export const getSiteColoursCss = async () => {
  const saved = await savedPalette();
  return saved && paletteCss(saved);
};

// The colours the site stands in now, the owner's or the store's own.
export const getSitePalette = async () =>
  (await savedPalette()) ?? palette(STORE_COLOURS);

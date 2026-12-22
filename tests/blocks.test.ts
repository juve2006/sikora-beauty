import { describe, expect, it } from 'vitest';
import { groupBanners, shownBlocks } from '@/lib/blocks';
import type { PageBlock } from '@/types';

const hero = (id: string): PageBlock => ({ id, blockType: 'hero', title: id });
const text = (id: string): PageBlock => ({
  id,
  blockType: 'text',
  title: id,
  text: id,
});

const ids = (blocks: PageBlock[]) =>
  groupBanners(blocks).map((group) =>
    Array.isArray(group) ? group.map(({ id }) => id) : group.id,
  );

describe('groupBanners', () => {
  it('gathers banners in a row into one slider and leaves the other blocks as they are', () => {
    expect(ids([hero('a'), hero('b'), hero('c'), text('t')])).toEqual([
      ['a', 'b', 'c'],
      't',
    ]);
  });

  it("puts a banner added at the page's foot into the slider at the first banner's place", () => {
    expect(ids([hero('a'), text('t'), text('u'), hero('b')])).toEqual([
      ['a', 'b'],
      't',
      'u',
    ]);
    expect(ids([text('t'), hero('a'), text('u'), hero('b')])).toEqual([
      't',
      ['a', 'b'],
      'u',
    ]);
  });

  it('keeps a page without banners as it is', () => {
    expect(groupBanners([text('t'), text('u')])).toEqual([
      text('t'),
      text('u'),
    ]);
    expect(groupBanners([])).toEqual([]);
  });
});

describe('shownBlocks', () => {
  it('drops a banner left with neither a title nor a photo, and keeps an untitled one with its photo', () => {
    const empty: PageBlock = { id: 'e', blockType: 'hero', image: null };
    const picture: PageBlock = {
      id: 'p',
      blockType: 'hero',
      image: { id: 1, alt: 'p', url: '/p.png', updatedAt: '', createdAt: '' },
    };
    const kept = shownBlocks([empty, hero('a'), picture, text('t')], true);
    expect(kept.map(({ id }) => id)).toEqual(['a', 'p', 't']);
  });

  // The banner after it is then the page's first block, and its title the page's h1.
  it('drops a skin type block with no routine to show or no title in this language', () => {
    const block: PageBlock = { id: 'c', blockType: 'skinType', title: 'c' };
    const kept = (routines: boolean, title = 'c') =>
      shownBlocks([{ ...block, title }, hero('a')], routines).map(
        ({ id }) => id,
      );
    expect(kept(true)).toEqual(['c', 'a']);
    expect(kept(false)).toEqual(['a']);
    expect(kept(true, '')).toEqual(['a']);
  });
});

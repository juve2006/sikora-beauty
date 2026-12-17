import { describe, expect, it } from 'vitest';
import { groupBanners } from '@/lib/blocks';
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

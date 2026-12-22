import type { BlockOf, PageBlock } from '@/types';

// A page's blocks in their order, its banners gathered into one list at the first banner's place: the
// page's slider (HeroSlider), a single banner a list of one. The admin's «Додати Block» puts a new
// banner at the page's foot, so a second banner there is the slider's next slide, not a banner of its
// own under the rest (the client's try, 2026-12).
// A page's blocks without those that have nothing to show: opening the page, one would take the page's
// h1 away. A save checks only its own language's title: one written in English alone leaves the Ukrainian
// page none, while an English page falls back to the Ukrainian. Such is a banner with neither a title nor
// a photo, its photo deleted from «Фото» or removed; and the skin type block with no title, or when no
// skin type has a routine.
export const shownBlocks = (blocks: PageBlock[], hasRoutines: boolean) =>
  blocks.filter((block) => {
    switch (block.blockType) {
      case 'hero':
        return (
          Boolean(block.title) ||
          (typeof block.image === 'object' && Boolean(block.image?.url))
        );
      case 'skinType':
        return hasRoutines && Boolean(block.title);
      default:
        return true;
    }
  });

export const groupBanners = (blocks: PageBlock[]) => {
  const banners = blocks.filter(
    (block): block is BlockOf<'hero'> => block.blockType === 'hero',
  );
  return blocks.flatMap<PageBlock | BlockOf<'hero'>[]>((block) => {
    if (block.blockType !== 'hero') return [block];
    return block === banners[0] ? [banners] : [];
  });
};

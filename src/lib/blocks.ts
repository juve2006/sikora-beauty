import type { BlockOf, PageBlock } from '@/types';

// A page's blocks in their order, its banners gathered into one list at the first banner's place: the
// page's slider (HeroSlider), a single banner a list of one. The admin's «Додати Block» puts a new
// banner at the page's foot, so a second banner there is the slider's next slide, not a banner of its
// own under the rest (the client's try, 2026-12).
// A page's blocks without a banner that has neither a title nor a photo: its photo deleted from
// «Фото», or removed in the other language's save, which checks only its own title. Shown, it would
// be an empty slide, and opening the page it would take the page's h1 away.
export const shownBlocks = (blocks: PageBlock[]) =>
  blocks.filter(
    (block) =>
      block.blockType !== 'hero' ||
      Boolean(block.title) ||
      (typeof block.image === 'object' && Boolean(block.image?.url)),
  );

export const groupBanners = (blocks: PageBlock[]) => {
  const banners = blocks.filter(
    (block): block is BlockOf<'hero'> => block.blockType === 'hero',
  );
  return blocks.flatMap<PageBlock | BlockOf<'hero'>[]>((block) => {
    if (block.blockType !== 'hero') return [block];
    return block === banners[0] ? [banners] : [];
  });
};

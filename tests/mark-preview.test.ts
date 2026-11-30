import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// The client half pulls @payloadcms/ui; what the server half hands it is the point here.
vi.mock('@/components/admin/mark-toggle', () => ({ default: () => null }));

const { default: MarkPreview } =
  await import('@/components/admin/mark-preview');
const { default: MarkToggle } = await import('@/components/admin/mark-toggle');

const photo = { id: 7, url: 'https://blob.example/a.png', filename: 'a b.png' };

async function preview(data: object | undefined, docs: object[]) {
  const find = vi.fn().mockResolvedValue({ docs });
  const render = MarkPreview as unknown as (
    props: object,
  ) => Promise<ReactElement<Record<string, unknown>> | null>;
  return { find, element: await render({ data, payload: { find } }) };
}

describe('the mark preview on a photo’s page', () => {
  it('offers a product’s photo as its file and as the storefront marks it', async () => {
    const { find, element } = await preview(photo, [{ id: 1 }]);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'products',
        where: { images: { in: [7] } },
        draft: true,
      }),
    );
    expect(element?.type).toBe(MarkToggle);
    expect(element?.props).toEqual({
      file: 'https://blob.example/a.png',
      marked: '/api/photo/v2/7/a%20b.png',
    });
  });

  it('says a photo no product holds gets no mark', async () => {
    const { element } = await preview(photo, []);
    expect(element?.type).toBe('p');
    expect(element?.props.children).toContain('знака на сайті немає');
  });

  it('shows nothing before a photo is uploaded', async () => {
    const { find, element } = await preview({}, [{ id: 1 }]);
    expect(element).toBeNull();
    expect(find).not.toHaveBeenCalled();
  });
});

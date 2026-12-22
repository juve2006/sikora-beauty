import { afterEach, expect, it, vi } from 'vitest';

import { toMono } from '@/lib/to-mono';

// Off to monobank's page (task `card-return`), in a window made here: the browser of the e2e tests
// never brings a page back from its memory, and they only say it did.
afterEach(() => vi.unstubAllGlobals());

it('leaves for mono, and reads the page again when the browser brings it back whole', () => {
  const location = { assign: vi.fn(), reload: vi.fn() };
  const page = Object.assign(new EventTarget(), { location });
  vi.stubGlobal('window', page);
  const shown = (persisted: boolean) =>
    page.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));

  toMono('https://pay.mbnk.biz/inv-1');
  expect(location.assign).toHaveBeenCalledExactlyOnceWith(
    'https://pay.mbnk.biz/inv-1',
  );
  shown(false);
  expect(location.reload).not.toHaveBeenCalled();
  shown(true);
  expect(location.reload).toHaveBeenCalledOnce();
});

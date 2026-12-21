import type { PayloadRequest } from 'payload';
import { describe, expect, it, vi } from 'vitest';

vi.stubEnv('DATABASE_URL', 'postgres://test:test@127.0.0.1:5999/none');
vi.stubEnv('PAYLOAD_SECRET', 'test-only-not-a-real-secret-0000000');
vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_rw_test_test');

// The admin's upload as the browser sends it, against the real config: first the key, then the leave to
// write it. Every name asked for is one a photo already has.
const ask = async (body: unknown, query = '') => {
  const { collections, endpoints } = await (
    await import('@/payload.config')
  ).default;
  const route = (endpoints || []).find(
    ({ path }) => path === '/vercel-blob-client-upload-route',
  );
  const taken = {
    id: 5,
    filename: (body as { filename?: unknown }).filename,
  };
  type Query = { where: { or: { filename: { equals: unknown } }[] } };
  const res = await route!.handler({
    searchParams: new URLSearchParams(query),
    json: async () => body,
    headers: new Headers(),
    user: { id: 1, collection: 'users', role: 'owner' },
    payload: {
      secret: 'test',
      logger: { error: vi.fn() },
      collections: {
        media: { config: collections.find(({ slug }) => slug === 'media') },
      },
      find: async ({ where }: Query) => ({
        docs: where.or[0].filename.equals === taken.filename ? [taken] : [],
      }),
      db: { findOne: async () => null },
    },
  } as unknown as PayloadRequest);
  return res.json();
};
const issue = (filename: unknown) =>
  ask(
    { collectionSlug: 'media', filename, mimeType: 'image/jpeg' },
    'issue-client-upload=1',
  );

describe('a photo uploaded in the admin under a name another photo has', () => {
  it('gets a name and a key of its own, and leave to write that key', async () => {
    const { clientUploadContext, filename, pathname } =
      await issue('serum.jpg');
    expect(filename).toMatch(/^serum_[0-9a-f]{8}\.jpg$/);
    expect(pathname).toMatch(/^[0-9a-f-]{36}\//);
    expect(pathname.split('/')[1]).toBe(filename);
    expect(clientUploadContext).not.toHaveProperty('allowOverwrite');

    const { clientToken } = await ask({
      type: 'blob.generate-client-token',
      payload: {
        pathname,
        multipart: false,
        clientPayload: JSON.stringify({
          collectionSlug: 'media',
          mimeType: 'image/jpeg',
          signedReceipt: clientUploadContext.signedReceipt,
        }),
      },
    });
    expect(clientToken).toMatch(/^vercel_blob_client_test_/);
  });

  // The marked photo's address holds the name and is cached for a year.
  it('gets another name each time', async () => {
    const [a, b] = [await issue('serum.jpg'), await issue('serum.jpg')];
    expect(a.filename).not.toBe(b.filename);
  });

  it('keeps the tail of a long name, and no half of an emoji', async () => {
    const long = `${'ї'.repeat(59)}😀${'ї'.repeat(200)}`;
    const { filename } = await issue(`${long}.jpg`);
    expect(filename).toMatch(/^ї{59}😀_[0-9a-f]{8}\.jpg$/u);
  });

  // `-cutout-` hides a file from the list, `<slug>-white-` and `<slug>-site-` make it the scripts'.
  it('does not get the name of a file of the scripts', async () => {
    for (const name of ['serum-cutout', 'serum-white', 'serum-site']) {
      const { filename } = await issue(`${name}.png`);
      expect(filename).not.toContain(`${name}-`);
    }
  });

  it('answers a request with no name as Payload does', async () => {
    for (const name of [7, '']) {
      await expect(issue(name)).rejects.toMatchObject({ status: 400 });
    }
  });
});

import path from 'node:path';
import type { Plugin } from 'payload';
import { uploadKeyRequest } from '@/lib/validators';

// `_`, as by `-cutout-` in its name a file is left out of the «Фото» list, and by `<slug>-white-` and
// `<slug>-site-` the scripts take it for their own. 60 characters: Payload cuts a name at 255 bytes,
// which would take the tail of a long one.
const withRandomTail = (filename: string) => {
  const { name, ext } = path.parse(filename);
  const tail = crypto.randomUUID().slice(0, 8);
  return `${[...name].slice(0, 60).join('')}_${tail}${ext}`;
};

// Every photo uploaded in the admin gets a name no other has: under a taken one Payload's Blob route
// loses photos (adr-20261130-photo-crop-with-sharp). Goes after `vercelBlobStorage`, whose route it
// wraps.
export const uniqueUploadNames: Plugin = (config) => ({
  ...config,
  endpoints: config.endpoints?.map((endpoint) =>
    endpoint.path !== '/vercel-blob-client-upload-route'
      ? endpoint
      : {
          ...endpoint,
          handler: async (req) => {
            if (req.searchParams.get('issue-client-upload') === '1') {
              const body = await req.json?.();
              const { data } = uploadKeyRequest.safeParse(body);
              // Without a name the route itself refuses the request.
              req.json = async () =>
                data
                  ? { ...body, filename: withRandomTail(data.filename) }
                  : body;
            }
            return endpoint.handler(req);
          },
        },
  ),
});

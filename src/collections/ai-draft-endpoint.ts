import type { Endpoint } from 'payload';

import { hasRole } from '@/lib/access';
import { aiFailure, draftTexts, NoDraft } from '@/lib/ai-draft-call';
import { aiDraftRequest } from '@/lib/validators';

// «Заповнити з AI» (ai-draft.tsx): drafts a product's texts from its brand's material and writes
// nothing — the form shows the draft, a person reads it (adr-20261028-reviewed-ai-content-drafts).
// Either role: both fill in the catalog.

const answer = (error: string, status: number) =>
  Response.json({ error }, { status });

export const aiDraftEndpoint: Endpoint = {
  path: '/ai-draft',
  method: 'post',
  handler: async (req) => {
    if (!hasRole({ req }))
      return answer('Лише для власника чи косметолога', 403);
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey)
      return answer('AI не налаштовано: немає ANTHROPIC_API_KEY', 503);
    const body = aiDraftRequest.safeParse(await req.json?.().catch(() => null));
    if (!body.success) return answer(body.error.issues[0].message, 400);
    const { name, material } = body.data;
    try {
      return Response.json(await draftTexts(apiKey, name, material));
    } catch (error) {
      if (error instanceof NoDraft) return answer(error.message, 502);
      console.error('AI draft:', aiFailure(error));
      return answer(`AI: ${aiFailure(error)}`, 502);
    }
  },
};

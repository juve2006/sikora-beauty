import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import { AI_MODEL, AI_SYSTEM } from '@/lib/ai-draft';
import { aiDraft } from '@/lib/validators';
import type { AiDraft } from '@/types';

// The model's call behind «Заповнити з AI» and `npm run brand-texts`. Apart from `ai-draft.ts`, which
// the admin's form imports, so that no SDK reaches the browser.

// The model gave no draft: its message is shown to a person as it is.
export class NoDraft extends Error {}

export function aiFailure(error: unknown) {
  if (error instanceof Anthropic.AuthenticationError)
    return 'ключ ANTHROPIC_API_KEY недійсний';
  if (error instanceof Anthropic.RateLimitError)
    return 'забагато запитів, спробуйте за хвилину';
  if (error instanceof Anthropic.APIError)
    return `відповів ${error.status}: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

export async function draftTexts(
  apiKey: string,
  name: string,
  material: string,
): Promise<AiDraft> {
  // Well inside a function's time; a request that hangs fails instead of using it up.
  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
  const response = await client.messages.parse({
    model: AI_MODEL,
    max_tokens: 16_000,
    system: AI_SYSTEM,
    messages: [
      {
        role: 'user',
        content: `Product: ${name}\n\nBrand material:\n${material}`,
      },
    ],
    // The answer is input from outside too (RULES.md): parsed against the schema, or null.
    output_config: { format: zodOutputFormat(aiDraft) },
  });
  if (response.stop_reason === 'refusal')
    throw new NoDraft('AI відмовився писати цей текст: заповніть вручну');
  if (!response.parsed_output)
    throw new NoDraft('AI повернув незрозумілу відповідь: спробуйте ще раз');
  return response.parsed_output;
}

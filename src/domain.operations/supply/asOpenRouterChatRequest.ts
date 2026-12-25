import type OpenAI from 'openai';

/**
 * .what = a chat request as openrouter reads it: the openai shape plus its sticky key
 * .why = openrouter sticks asks that share a `session_id` to one host (F7); the
 *        openai sdk's type has no such field, so this type names it
 *
 * .note = removal: when the openai sdk's request type declares `session_id`,
 *         this type collapses to the sdk's own
 */
export type OpenRouterChatRequest =
  OpenAI.ChatCompletionCreateParamsNonStreaming & { session_id: string };

/**
 * .what = keys a chat request by its family, so openrouter sticks the family to one host
 * .why = every ask of a family sends one `session_id`; in set mode it is the
 *        whole of the affinity (F9)
 */
export const asOpenRouterChatRequest = (input: {
  request: OpenAI.ChatCompletionCreateParamsNonStreaming;
  family: string;
}): OpenRouterChatRequest => ({
  ...input.request,
  session_id: input.family,
});

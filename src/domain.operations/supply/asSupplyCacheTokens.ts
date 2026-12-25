import type OpenAI from 'openai';

import { asBrainSizeTokens } from '../../infra/cast/asBrainSizeTokens';

/**
 * .what = the prompt tokens a reply billed, and how many of them the host read from its cache
 * .why = the cache report and the flag read these two counts; a reply with no
 *        `cached_tokens` read none, so it reads as 0, never absent
 *
 * .note = composes `asBrainSizeTokens`, the one read of openrouter's `usage`
 *         shape; its disjoint `input` plus `cache.get` is the whole prompt
 */
export const asSupplyCacheTokens = (input: {
  response: OpenAI.ChatCompletion;
}): { prompt: number; cached: number } => {
  const tokens = asBrainSizeTokens({ usage: input.response.usage });
  return {
    prompt: tokens.input + tokens.cache.get,
    cached: tokens.cache.get,
  };
};

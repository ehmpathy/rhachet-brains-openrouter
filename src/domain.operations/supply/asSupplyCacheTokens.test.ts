import type OpenAI from 'openai';

import { asSupplyCacheTokens } from './asSupplyCacheTokens';

/**
 * .what = a reply, shaped as openrouter returns its usage
 * .why = the counts read only `usage`
 *
 * .note = the cast stands in for the full reply; only `usage` is read.
 *         removal: when the cast takes `{ usage }` alone, the fixture fits with no cast
 */
const genResponse = (input: { usage: unknown }): OpenAI.ChatCompletion =>
  ({
    id: 'gen-fake',
    choices: [],
    usage: input.usage,
  }) as unknown as OpenAI.ChatCompletion;

describe('asSupplyCacheTokens', () => {
  const TEST_CASES = [
    {
      description: 'a warm reply reads its prompt and cached counts',
      given: {
        usage: {
          prompt_tokens: 13600,
          prompt_tokens_details: { cached_tokens: 13568 },
        },
      },
      expect: { prompt: 13600, cached: 13568 },
    },
    {
      description: 'a reply with no cached_tokens read none (case=6 [t1])',
      given: { usage: { prompt_tokens: 900 } },
      expect: { prompt: 900, cached: 0 },
    },
    {
      description: 'a reply with no usage reads 0 and 0',
      given: { usage: undefined },
      expect: { prompt: 0, cached: 0 },
    },
  ];

  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(
        asSupplyCacheTokens({
          response: genResponse({ usage: thisCase.given.usage }),
        }),
      ).toEqual(thisCase.expect);
    }),
  );
});

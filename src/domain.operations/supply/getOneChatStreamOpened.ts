import { type IsoDuration, sumDurations, toMilliseconds } from 'iso-time';
import type OpenAI from 'openai';

import { asProviderPreference } from './asProviderPreference';
import type { SupplyFilters } from './asSupplyFilters';
import { SDK_TIMEOUT_MARGIN } from './SDK_TIMEOUT_MARGIN';

/**
 * .what = one streamed chat completion opened on one host, with usage in its last chunk
 * .why = the floor hop's raw i/o: the sdk call that admits one tag alone, with no
 *        fallback and no sdk retries, cancellable by the hop's abort signal
 *
 * .note = no sdk retries: a throttled host would wait out `retry-after` twice before
 *         the walk could try the next host (F25)
 * .note = the sdk's own timer sits a margin past the bound, so the hop's bound ends
 *         the call first
 * .note = the request type is the openai sdk's own type name
 */
export const getOneChatStreamOpened = (
  input: {
    request: OpenAI.ChatCompletionCreateParamsNonStreaming;
    filters: SupplyFilters;
    tag: string;
    bound: IsoDuration;
    signal: AbortSignal;
  },
  context: { openai: OpenAI },
): Promise<
  AsyncIterable<OpenAI.ChatCompletionChunk> & { controller: AbortController }
> =>
  context.openai.chat.completions.create(
    {
      ...input.request,
      stream: true,
      stream_options: { include_usage: true },
      // .note = `provider` is openrouter's field, absent from the openai sdk's type
      ...{
        provider: asProviderPreference({
          filters: input.filters,
          only: [input.tag],
          fallbackWithinOnly: false, // one tag per hop: the walk owns the next step
        }),
      },
    },
    {
      maxRetries: 0, // the walk is the retry (F25)
      signal: input.signal,
      timeout: toMilliseconds(sumDurations(input.bound, SDK_TIMEOUT_MARGIN)),
    },
  );

import type OpenAI from 'openai';

/**
 * .what = a tool call as its deltas accumulate, by index
 * .why = a host streams one tool call over many chunks: its id and name once,
 *        its arguments in pieces
 */
type ToolCallDraft = { id: string; name: string; arguments: string };

/**
 * .what = the characters a chunk carries, of content, thought, and tool arguments
 * .why = the clocks count output as characters ÷ 4; a chunk holds ~2.3 tokens,
 *        so a chunk count is no token count
 */
export const asChunkOutputChars = (input: {
  chunk: OpenAI.ChatCompletionChunk;
}): number => {
  const delta: unknown = input.chunk.choices?.[0]?.delta;
  if (typeof delta !== 'object' || delta === null) return 0;
  const content =
    'content' in delta && typeof delta.content === 'string'
      ? delta.content.length
      : 0;
  const thought =
    'reasoning' in delta && typeof delta.reasoning === 'string'
      ? delta.reasoning.length
      : 0;
  const toolArgs =
    'tool_calls' in delta && Array.isArray(delta.tool_calls)
      ? delta.tool_calls.reduce(
          (sum: number, call: { function?: { arguments?: string } }) =>
            sum + (call.function?.arguments?.length ?? 0),
          0,
        )
      : 0;
  return content + thought + toolArgs;
};

/**
 * .what = openrouter's `provider` field on a chunk, if present
 * .why = openrouter adds who served to each chunk; the openai types omit it
 */
const asChunkProvider = (input: {
  chunk: OpenAI.ChatCompletionChunk;
}): string | null =>
  'provider' in input.chunk && typeof input.chunk.provider === 'string'
    ? input.chunk.provider
    : null;

/**
 * .what = one completion, assembled from the chunks of its stream
 * .why = every ask streams (F17), yet each reader downstream reads one completion:
 *        the reply check, the supply facts, the atom's message and usage
 *
 * .note = `failedMidStream` marks a stream that ended in an error event; the
 *         reply then ends with `finish_reason: 'error'`, the shape openrouter
 *         sends for a host that failed after it began (`isReplyFailed`)
 * .note = an absent finish reason stays null, which `isReplyFailed` reads as
 *         never ended
 */
export const asChatCompletionFromChunks = (input: {
  chunks: OpenAI.ChatCompletionChunk[];
  failedMidStream: boolean;
}): OpenAI.ChatCompletion => {
  const first = input.chunks[0];
  const content = input.chunks
    .map((chunk) => chunk.choices?.[0]?.delta?.content ?? '')
    .join('');

  // each tool call accumulates by its index
  const toolCalls = input.chunks
    .flatMap((chunk) => chunk.choices?.[0]?.delta?.tool_calls ?? [])
    .reduce<Record<number, ToolCallDraft>>((acc, call) => {
      const prior = acc[call.index] ?? { id: '', name: '', arguments: '' };
      return {
        ...acc,
        [call.index]: {
          id: call.id ?? prior.id,
          name: call.function?.name ?? prior.name,
          arguments: prior.arguments + (call.function?.arguments ?? ''),
        },
      };
    }, {});
  const toolCallList = Object.entries(toolCalls)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, call]) => ({
      id: call.id,
      type: 'function' as const,
      function: { name: call.name, arguments: call.arguments },
    }));

  // the last finish reason, the last usage, the first provider named
  const finishReason = input.failedMidStream
    ? 'error'
    : ([...input.chunks]
        .reverse()
        .map((chunk) => chunk.choices?.[0]?.finish_reason)
        .find((reason) => reason !== null && reason !== undefined) ?? null);
  const usage =
    [...input.chunks].reverse().find((chunk) => chunk.usage)?.usage ??
    undefined;
  const provider =
    input.chunks
      .map((chunk) => asChunkProvider({ chunk }))
      .find((name) => name !== null) ?? null;

  // .note = shaped as the openai completion; `provider` and an 'error' finish
  //         reason are openrouter's additions, read by `in` guards downstream.
  //         the cast names the sdk type the readers take; removal: when the
  //         readers take a structural type of their own
  return {
    id: first?.id ?? '',
    object: 'chat.completion',
    created: first?.created ?? 0,
    model: first?.model ?? '',
    ...(provider !== null ? { provider } : {}),
    ...(usage !== undefined ? { usage } : {}),
    choices: [
      {
        index: 0,
        logprobs: null,
        finish_reason: finishReason,
        message: {
          role: 'assistant',
          content,
          refusal: null,
          ...(toolCallList.length ? { tool_calls: toolCallList } : {}),
        },
      },
    ],
  } as OpenAI.ChatCompletion;
};

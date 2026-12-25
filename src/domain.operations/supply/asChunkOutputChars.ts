import type OpenAI from 'openai';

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

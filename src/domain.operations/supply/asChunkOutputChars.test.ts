import type OpenAI from 'openai';

import { asChunkOutputChars } from './asChunkOutputChars';

type ChunkDelta = OpenAI.ChatCompletionChunk.Choice.Delta & {
  reasoning?: string;
};

/**
 * .what = one stream chunk with a given delta
 * .why = each case builds a stream from deltas alone
 */
const genChunk = (input: {
  delta: ChunkDelta;
  finishReason?: OpenAI.ChatCompletionChunk.Choice['finish_reason'];
  usage?: OpenAI.CompletionUsage;
  provider?: string;
}): OpenAI.ChatCompletionChunk => ({
  id: 'gen-123',
  object: 'chat.completion.chunk',
  created: 1_766_664_000,
  model: 'deepseek/deepseek-v4.1-flash',
  choices: [
    { index: 0, delta: input.delta, finish_reason: input.finishReason ?? null },
  ],
  ...(input.usage ? { usage: input.usage } : {}),
  ...(input.provider ? { provider: input.provider } : {}),
});

describe('asChunkOutputChars', () => {
  const TEST_CASES: {
    description: string;
    given: { chunk: OpenAI.ChatCompletionChunk };
    expect: { output: number };
  }[] = [
    {
      description: 'content characters count',
      given: { chunk: genChunk({ delta: { content: 'hello' } }) },
      expect: { output: 5 },
    },
    {
      description: 'thought characters count',
      given: { chunk: genChunk({ delta: { reasoning: 'hmm…' } }) },
      expect: { output: 4 },
    },
    {
      description: 'tool argument characters count, across calls',
      given: {
        chunk: genChunk({
          delta: {
            tool_calls: [
              { index: 0, function: { arguments: '{"a"' } },
              { index: 1, function: { arguments: ':1}' } },
              { index: 2, id: 'call_c' },
            ],
          },
        }),
      },
      expect: { output: 7 },
    },
    {
      description: 'content, thought, and tool arguments sum',
      given: {
        chunk: genChunk({
          delta: {
            content: 'ab',
            reasoning: 'cde',
            tool_calls: [{ index: 0, function: { arguments: 'fghi' } }],
          },
        }),
      },
      expect: { output: 9 },
    },
    {
      description: 'an empty delta counts zero',
      given: { chunk: genChunk({ delta: {} }) },
      expect: { output: 0 },
    },
    {
      description: 'a chunk with no choices counts zero',
      given: { chunk: { ...genChunk({ delta: {} }), choices: [] } },
      expect: { output: 0 },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asChunkOutputChars(thisCase.given)).toEqual(
        thisCase.expect.output,
      );
    }),
  );
});

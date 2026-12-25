import type OpenAI from 'openai';
import { given, then, useThen, when } from 'test-fns';

import {
  asChatCompletionFromChunks,
  asChunkOutputChars,
} from './asChatCompletionFromChunks';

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

const USAGE_FINAL: OpenAI.CompletionUsage = {
  prompt_tokens: 12,
  completion_tokens: 4,
  total_tokens: 16,
};

describe('asChatCompletionFromChunks', () => {
  given('[case1] a content stream that ends with stop and usage', () => {
    when('[t0] the chunks are assembled', () => {
      const completion = useThen('it assembles', async () =>
        asChatCompletionFromChunks({
          chunks: [
            genChunk({ delta: { role: 'assistant', content: '' } }),
            genChunk({ delta: { content: 'hel' }, provider: 'Wafer' }),
            genChunk({ delta: { content: 'lo' } }),
            genChunk({ delta: {}, finishReason: 'stop' }),
            genChunk({ delta: {}, usage: USAGE_FINAL }),
          ],
          failedMidStream: false,
        }),
      );
      then('the content is joined', () => {
        expect(completion.choices[0]?.message.content).toEqual('hello');
      });
      then('the finish reason is the last one sent', () => {
        expect(completion.choices[0]?.finish_reason).toEqual('stop');
      });
      then('the usage is read from the last chunk that carries it', () => {
        expect(completion.usage).toEqual(USAGE_FINAL);
      });
      then('the provider is read from the chunks', () => {
        expect('provider' in completion && completion.provider).toEqual(
          'Wafer',
        );
      });
      then('the id and model are read from the first chunk', () => {
        expect({ id: completion.id, model: completion.model }).toEqual({
          id: 'gen-123',
          model: 'deepseek/deepseek-v4.1-flash',
        });
      });
      then('no tool calls are attached', () => {
        expect(completion.choices[0]?.message.tool_calls).toBeUndefined();
      });
    });
  });

  given('[case2] two tool calls streamed in pieces, interleaved', () => {
    when('[t0] the chunks are assembled', () => {
      const completion = useThen('it assembles', async () =>
        asChatCompletionFromChunks({
          chunks: [
            genChunk({
              delta: {
                tool_calls: [
                  {
                    index: 1,
                    id: 'call_b',
                    function: { name: 'getWave', arguments: '{"spot"' },
                  },
                ],
              },
            }),
            genChunk({
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: 'call_a',
                    function: { name: 'getTide', arguments: '{"at":' },
                  },
                ],
              },
            }),
            genChunk({
              delta: {
                tool_calls: [{ index: 0, function: { arguments: '"noon"}' } }],
              },
            }),
            genChunk({
              delta: {
                tool_calls: [
                  { index: 1, function: { arguments: ':"pipeline"}' } },
                ],
              },
            }),
            genChunk({ delta: {}, finishReason: 'tool_calls' }),
          ],
          failedMidStream: false,
        }),
      );
      then('each tool call accumulates by index, in index order', () => {
        expect(completion.choices[0]?.message.tool_calls).toEqual([
          {
            id: 'call_a',
            type: 'function',
            function: { name: 'getTide', arguments: '{"at":"noon"}' },
          },
          {
            id: 'call_b',
            type: 'function',
            function: { name: 'getWave', arguments: '{"spot":"pipeline"}' },
          },
        ]);
      });
      then('the finish reason is tool_calls', () => {
        expect(completion.choices[0]?.finish_reason).toEqual('tool_calls');
      });
    });
  });

  given('[case3] a stream that failed mid-reply', () => {
    when('[t0] the chunks are assembled', () => {
      const completion = useThen('it assembles', async () =>
        asChatCompletionFromChunks({
          chunks: [genChunk({ delta: { content: 'par' } })],
          failedMidStream: true,
        }),
      );
      then('the finish reason is error', () => {
        expect(completion.choices[0]?.finish_reason).toEqual('error');
      });
      then('the partial content is kept', () => {
        expect(completion.choices[0]?.message.content).toEqual('par');
      });
    });
  });

  given('[case4] a stream with no finish reason, no usage, no provider', () => {
    when('[t0] the chunks are assembled', () => {
      const completion = useThen('it assembles', async () =>
        asChatCompletionFromChunks({
          chunks: [genChunk({ delta: { content: 'x' } })],
          failedMidStream: false,
        }),
      );
      then('the finish reason stays null', () => {
        expect(completion.choices[0]?.finish_reason).toBeNull();
      });
      then('no usage is attached', () => {
        expect(completion.usage).toBeUndefined();
      });
      then('no provider is attached', () => {
        expect('provider' in completion).toEqual(false);
      });
    });
  });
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

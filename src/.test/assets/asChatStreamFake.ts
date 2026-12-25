import OpenAI from 'openai';

/**
 * .what = a reply a fake host gives, in the non-stream shape a test declares
 * .why = each fake declares one whole reply; this turns it into the stream the
 *        floor walk reads, so a fake is written once for both supply modes
 */
export type ChatReplyFake = {
  id?: string;
  provider?: string;
  error?: { message: string; code: number };
  choices?: {
    index: number;
    finish_reason: string | null;
    message: { role: string; content?: string | null };
  }[];
  usage?: Record<string, unknown>;
};

/**
 * .what = the stream chunks a whole reply arrives as: its content, then its end
 * .why = the floor walk assembles chunks into one completion; the fake sends the
 *        two chunks a real short reply does
 */
const asChunksOfReply = (input: { reply: ChatReplyFake }): unknown[] => {
  const choice = input.reply.choices?.[0];
  const head = {
    id: input.reply.id ?? 'gen-fake',
    object: 'chat.completion.chunk',
    created: 1_760_000_000,
    model: 'fake',
    ...(input.reply.provider ? { provider: input.reply.provider } : {}),
  };
  const content = choice?.message.content ?? '';
  return [
    ...(content
      ? [
          {
            ...head,
            choices: [
              {
                index: 0,
                delta: { role: 'assistant', content },
                finish_reason: null,
              },
            ],
          },
        ]
      : []),
    {
      ...head,
      choices: [
        { index: 0, delta: {}, finish_reason: choice?.finish_reason ?? null },
      ],
      ...(input.reply.usage ? { usage: input.reply.usage } : {}),
    },
  ];
};

/**
 * .what = a fake chat stream that yields one whole reply as chunks
 * .why = the floor walk streams each hop; a fake host answers in the stream shape
 *
 * .note = a reply with an `error` and no `choices` is a host that failed after it
 *         began: the stream raises the error event openrouter sends, under no status
 * .note = deliberate mutation: `cursor` is the iterator's own position, local here
 */
export const asChatStreamFake = (input: {
  reply: ChatReplyFake;
}): AsyncIterable<OpenAI.ChatCompletionChunk> & {
  controller: AbortController;
} => {
  const isFailedAfterBegun = !!input.reply.error && !input.reply.choices;
  const chunks = isFailedAfterBegun ? [] : asChunksOfReply(input);
  const cursor = { at: 0 };
  return {
    controller: new AbortController(),
    [Symbol.asyncIterator]: () => ({
      next: async (): Promise<IteratorResult<OpenAI.ChatCompletionChunk>> => {
        if (isFailedAfterBegun)
          throw new OpenAI.APIError(
            undefined,
            input.reply.error,
            input.reply.error?.message,
            undefined,
          );
        const value = chunks[cursor.at];
        cursor.at += 1;
        if (value === undefined) return { done: true, value: undefined };
        return { done: false, value: value as OpenAI.ChatCompletionChunk }; // .note = a fake chunk holds only the fields the walk reads. removal: when the assembler takes a structural chunk type
      },
    }),
  };
};

/**
 * .what = a fake openai client that streams its whole reply when asked to stream
 * .why = a fake written for whole replies serves the floor walk too, which
 *        streams each hop; the admitted set keeps the whole reply
 *
 * .note = the cast stands in for the full client; only `chat.completions.create`
 *         is reached. removal: when the context declares that one method as its
 *         own structural type
 */
export const asOpenAiStreamable = (input: { openai: OpenAI }): OpenAI =>
  ({
    chat: {
      completions: {
        create: async (
          request: { stream?: boolean },
          options?: Record<string, unknown>,
        ) => {
          const reply: ChatReplyFake = await (
            input.openai.chat.completions.create as unknown as (
              request: unknown,
              options: unknown,
            ) => Promise<ChatReplyFake>
          )(request, options);
          return request.stream ? asChatStreamFake({ reply }) : reply;
        },
      },
    },
  }) as unknown as OpenAI;

/**
 * .what = a whole reply, sent as the server-sent events of a stream
 * .why = a local http stub plays openrouter over a real socket; a streamed hop
 *        reads events, so the stub answers in that shape when asked to stream
 */
export const asChatSseFromReply = (input: { reply: ChatReplyFake }): string =>
  [
    ...asChunksOfReply(input).map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`),
    'data: [DONE]\n\n',
  ].join('');

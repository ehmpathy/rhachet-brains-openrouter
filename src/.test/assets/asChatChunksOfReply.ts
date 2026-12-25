import type { ChatReplyFake } from './ChatReplyFake';

/**
 * .what = the stream chunks a whole reply arrives as: its content, then its end
 * .why = the floor walk assembles chunks into one completion; the fake sends the
 *        two chunks a real short reply does
 */
export const asChatChunksOfReply = (input: { reply: ChatReplyFake }): unknown[] => {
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

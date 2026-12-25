import OpenAI from 'openai';

import { asChatChunksOfReply } from './asChatChunksOfReply';
import type { ChatReplyFake } from './ChatReplyFake';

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
  const chunks = isFailedAfterBegun ? [] : asChatChunksOfReply(input);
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

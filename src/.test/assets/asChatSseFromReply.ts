import { asChatChunksOfReply } from './asChatChunksOfReply';
import type { ChatReplyFake } from './ChatReplyFake';

/**
 * .what = a whole reply, sent as the server-sent events of a stream
 * .why = a local http stub plays openrouter over a real socket; a streamed hop
 *        reads events, so the stub answers in that shape when asked to stream
 */
export const asChatSseFromReply = (input: { reply: ChatReplyFake }): string =>
  [
    ...asChatChunksOfReply(input).map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`),
    'data: [DONE]\n\n',
  ].join('');

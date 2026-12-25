import type OpenAI from 'openai';

import { asChatStreamFake } from './asChatStreamFake';
import type { ChatReplyFake } from './ChatReplyFake';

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

import { createHmac } from 'crypto';
import type OpenAI from 'openai';

/**
 * .what = how many chars of the messages, as sent, name a family
 * .why = asks whose heads match share a cache prefix; a fan's partitions
 *        diverge after the shared head, so the tail must not split them (F2)
 *
 * .note = a guess at a boundary no host publishes; it drives the key and the
 *         warm record, never the rank. a fan whose shared head is shorter than
 *         this splits into one family per partition
 */
const FAMILY_HEAD_CHARS = 4096;

/**
 * .what = the family key of an ask: a keyed hash of every field a host caches as prefix
 * .why = every ask of a family sends this as `session_id`, openrouter's sticky
 *        key (F7); the warm record and the report read it too
 *
 * .note = the prefix a host caches holds the tools and the response schema as
 *         well as the messages, so all three name the family. two asks with one
 *         message head and two schemas are two families, never one
 * .note = keyed by `secret` (the caller's api key), never a bare hash: the key
 *         goes upstream on every ask, `privacy=full` ones included, and a bare
 *         hash of a prompt head lets any reader confirm a guessed prompt. the
 *         same key on every machine of one account keeps the family stable
 */
export const asSupplyFamilyKey = (input: {
  model: string;
  request: Pick<
    OpenAI.ChatCompletionCreateParamsNonStreaming,
    'messages' | 'tools' | 'response_format'
  >;
  secret: string;
}): string => {
  const head = JSON.stringify(input.request.messages).slice(
    0,
    FAMILY_HEAD_CHARS,
  );
  const digest = createHmac('sha256', input.secret)
    .update(
      JSON.stringify({
        model: input.model,
        tools: input.request.tools ?? null,
        responseFormat: input.request.response_format ?? null,
        head,
      }),
    )
    .digest('hex');
  return `fam_${digest.slice(0, 32)}`;
};

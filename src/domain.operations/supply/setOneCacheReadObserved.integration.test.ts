import { now, sleep } from 'iso-time';
import type OpenAI from 'openai';
import { given, then, useThen, when } from 'test-fns';

import { sdkOpenRouterEndpoints } from './sdkOpenRouterEndpoints';
import { setOneCacheReadObserved } from './setOneCacheReadObserved';

/**
 * .what = a model id this run alone writes to, so no real model's records are touched
 * .why = the records live in the machine's shared disk cache
 */
const MODEL = `test/cache-observer-${Date.now().toString(36)}`;
const TAG = 'host-lists-a-cache';
const FAMILY = 'fam_11111111111111111111111111111111';

/**
 * .what = a reply that billed a long head and read none of it
 * .why = the observer reads only `usage`; the rest is not reached
 *
 * .note = the cast stands in for the full reply; only `usage` is read.
 *         removal: when the observer takes `{ usage }` alone, the fixture fits with no cast
 */
const RESPONSE_MISS = {
  id: 'gen-fake',
  choices: [],
  usage: { prompt_tokens: 13600, prompt_tokens_details: { cached_tokens: 0 } },
} as unknown as OpenAI.ChatCompletion;

/**
 * .what = observes one miss reply on the real disk
 * .why = each step of the flow is the same call; only the disk moves.
 *        each ask is sent now, after the reply before it landed
 */
const runObserveMiss = async () => {
  await sleep({ milliseconds: 2 }); // .note = each ask is sent after the prior serve; two in one ms would tie
  return setOneCacheReadObserved(
    {
      model: MODEL,
      tag: TAG,
      family: FAMILY,
      response: RESPONSE_MISS,
      sentAt: now({ precision: 'milli.x10^-3' }),
    },
    { sdkOpenRouterEndpoints },
  );
};

// .why = case=5 end to end on the real store: warm, miss, miss, flag, and
//        `cache` then reads the host as flagged
describe('setOneCacheReadObserved.integration', () => {
  given(
    '[case1] a host that lists a cache and reads none, on the real disk',
    () => {
      when('[t0] three asks of one family land on it in turn', () => {
        const scene = useThen('each reports', async () => {
          const cold = await runObserveMiss();
          const warmFirst = await runObserveMiss();
          const warmSecond = await runObserveMiss();
          const flaggedTags =
            await sdkOpenRouterEndpoints.getAllCacheFlaggedTags({
              model: MODEL,
              tags: [TAG, 'host-other'],
            });
          return { cold, warmFirst, warmSecond, flaggedTags };
        });

        then('the first is cold, and counts no miss', () => {
          expect(scene.cold.warm).toEqual(false);
          expect(scene.cold.flagged).toEqual(null);
        });

        then('the second is a warm miss, below the bar', () => {
          expect(scene.warmFirst.warm).toEqual(true);
          expect(scene.warmFirst.flagged).toEqual(null);
        });

        then('the third flags the host, and says so', () => {
          expect(scene.warmSecond.flagged).toEqual(TAG);
        });

        then('the flag is on disk for that host alone', () => {
          expect(scene.flaggedTags).toEqual([TAG]);
        });
      });
    },
  );
});

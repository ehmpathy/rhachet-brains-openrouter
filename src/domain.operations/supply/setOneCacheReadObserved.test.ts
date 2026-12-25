import { MalfunctionError } from 'helpful-errors';
import { asIsoTimeStamp, type IsoTimeStamp } from 'iso-time';
import type OpenAI from 'openai';
import { getError, given, then, useThen, when } from 'test-fns';

import { CacheRecordsContendedError } from '../../domain.objects/CacheRecordsContendedError';
import { asCacheEvidence } from './asCacheEvidence';
import { asCacheEvidenceAdded } from './asCacheEvidenceAdded';
import { CACHE_FLAG_DURATION } from './CACHE_FLAG_DURATION';
import { CACHE_WARM_WINDOW } from './CACHE_WARM_WINDOW';
import { isCacheEvidenceFlaggedAt } from './isCacheEvidenceFlaggedAt';
import { setOneCacheReadObserved } from './setOneCacheReadObserved';

const MODEL = 'deepseek/deepseek-v4.1-flash';
const TAG = 'relace';
const FAMILY = 'fam_0123456789abcdef0123456789abcdef';

// a fixed clock: the head was served a minute before every warm ask was sent
const SERVED_AT = asIsoTimeStamp('2026-12-25T10:00:00.000Z');
const SENT_AT_WARM = asIsoTimeStamp('2026-12-25T10:01:00.000Z');

/**
 * .what = a reply, shaped as openrouter returns its usage
 * .why = the observer reads only `usage`
 *
 * .note = the cast stands in for the full reply; only `usage` is read.
 *         removal: when the observer takes `{ usage }` alone, the fixture fits with no cast
 */
const genResponse = (input: {
  prompt: number;
  cached: number;
}): OpenAI.ChatCompletion =>
  ({
    id: 'gen-fake',
    choices: [],
    usage: {
      prompt_tokens: input.prompt,
      prompt_tokens_details: { cached_tokens: input.cached },
    },
  }) as unknown as OpenAI.ChatCompletion;

/**
 * .what = a fake disk for the served, count, and flag records
 * .why = the observer's only contract with the disk is these three calls; no fs.
 *        the real disk's reads — the corrupt entry, the concurrent add, the
 *        bounded served record — are proven in `sdkOpenRouterEndpoints.cacheRecords.integration`
 *
 * .note = deliberate mutation: the fake stands in for a disk, so it holds state
 * .note = `served: 'held'` keeps `servedAt` as given, whatever the observer
 *         writes — a head served once, before every ask. `served: 'real'`
 *         stores what the observer writes, as the disk does
 * .note = `fault` makes every evidence write throw it, as a failed disk would
 * .note = the evidence write runs the shipped reduce (`asCacheEvidenceAdded`), so
 *         the order cases below grade the real flag logic
 */
const genSdkFake = (input: {
  servedAt: IsoTimeStamp | null;
  served: 'held' | 'real';
  fault: Error | null;
}) => {
  const state = {
    servedAt: input.servedAt,
    record: undefined as string | undefined,
    counts: { misses: 0, reads: 0 },
    flagged: new Set<string>(),
  };
  return {
    state,
    getOneServedAt: async () => state.servedAt,
    setOneServedAt: async (q: { at: IsoTimeStamp }) => {
      if (input.served === 'real') state.servedAt = q.at;
    },
    setOneCacheEvidenceAdded: async (q: {
      tag: string;
      outcome: 'miss' | 'read';
      at: IsoTimeStamp;
    }) => {
      if (input.fault) throw input.fault;
      // .note = the real reduce, over an in-memory record: the flag logic under test is the shipped one
      state.record = asCacheEvidenceAdded({
        prior: state.record,
        outcome: q.outcome,
        at: q.at,
        window: CACHE_WARM_WINDOW,
        flagFor: CACHE_FLAG_DURATION,
      });
      const evidence = asCacheEvidence({ cached: state.record });
      state.counts = { misses: evidence.misses, reads: evidence.reads };
      const isFlagged = isCacheEvidenceFlaggedAt({ evidence, at: q.at });
      if (isFlagged) state.flagged.add(q.tag);
      if (!isFlagged) state.flagged.delete(q.tag);
      return { flagged: isFlagged };
    },
  };
};

/**
 * .what = runs the observer on one reply, against the fake disk
 * .why = every case shares one model, one host, one family; the counts and the send time vary
 */
const runObserve = (input: {
  sdk: ReturnType<typeof genSdkFake>;
  tokens: { prompt: number; cached: number };
  sentAt: IsoTimeStamp;
}) =>
  setOneCacheReadObserved(
    {
      model: MODEL,
      tag: TAG,
      family: FAMILY,
      response: genResponse(input.tokens),
      sentAt: input.sentAt,
    },
    { sdkOpenRouterEndpoints: input.sdk },
  );

const TOKENS_MISS = { prompt: 13600, cached: 0 };
const TOKENS_READ = { prompt: 13600, cached: 13568 };

describe('setOneCacheReadObserved', () => {
  given('[case1] a head never served on this host', () => {
    when('[t0] the reply reads none', () => {
      const sdk = genSdkFake({ servedAt: null, served: 'held', fault: null });
      const report = useThen('it reports', () =>
        runObserve({ sdk, tokens: TOKENS_MISS, sentAt: SENT_AT_WARM }),
      );
      then('it is cold, counts no miss, and is recorded', () => {
        expect(report.warm).toEqual(false);
        expect(sdk.state.counts).toEqual({ misses: 0, reads: 0 });
        expect(report.recorded).toEqual(true);
      });
    });
  });

  given(
    '[case2] a head served on a host before each ask was sent, the flag journey',
    () => {
      when('[t0] two warm misses', () => {
        const sdk = genSdkFake({
          servedAt: SERVED_AT,
          served: 'held',
          fault: null,
        });
        const scene = useThen('both report', async () => ({
          first: await runObserve({
            sdk,
            tokens: TOKENS_MISS,
            sentAt: SENT_AT_WARM,
          }),
          second: await runObserve({
            sdk,
            tokens: TOKENS_MISS,
            sentAt: SENT_AT_WARM,
          }),
        }));
        then('both are warm', () => {
          expect([scene.first.warm, scene.second.warm]).toEqual([true, true]);
        });
        then('the second flags the host, and says so on its reply', () => {
          expect(scene.first.flagged).toEqual(null);
          expect(scene.second.flagged).toEqual(TAG);
          expect([...sdk.state.flagged]).toEqual([TAG]);
        });
        then('the reply that wrote the flag matches snapshot', () => {
          expect(scene.second).toMatchSnapshot();
        });
      });

      // .why = the flag must follow the evidence, never the order replies land in:
      //        a host that read for any ask of the window ends unflagged
      const ORDERS = [
        {
          description: 'miss, read, miss',
          order: [TOKENS_MISS, TOKENS_READ, TOKENS_MISS],
        },
        {
          description: 'miss, miss, read',
          order: [TOKENS_MISS, TOKENS_MISS, TOKENS_READ],
        },
        {
          description: 'read, miss, miss',
          order: [TOKENS_READ, TOKENS_MISS, TOKENS_MISS],
        },
      ];
      ORDERS.map((thisOrder) =>
        when(
          `[t1] two warm misses and a read land as ${thisOrder.description}`,
          () => {
            const sdk = genSdkFake({
              servedAt: SERVED_AT,
              served: 'held',
              fault: null,
            });
            useThen('each reports', async () => {
              for (const tokens of thisOrder.order)
                await runObserve({ sdk, tokens, sentAt: SENT_AT_WARM }); // .note = in turn: the order is the case
              return { landed: thisOrder.order.length };
            });
            then('the host ends unflagged: a read sits in the window', () => {
              expect([...sdk.state.flagged]).toEqual([]);
            });
          },
        ),
      );

      when('[t2] two warm misses on a head too short to cache', () => {
        const sdk = genSdkFake({
          servedAt: SERVED_AT,
          served: 'held',
          fault: null,
        });
        useThen('both report', async () => ({
          first: await runObserve({
            sdk,
            tokens: { prompt: 40, cached: 0 },
            sentAt: SENT_AT_WARM,
          }),
          second: await runObserve({
            sdk,
            tokens: { prompt: 40, cached: 0 },
            sentAt: SENT_AT_WARM,
          }),
        }));
        then('no miss is counted, and no host is flagged (F16)', () => {
          expect(sdk.state.counts).toEqual({ misses: 0, reads: 0 });
          expect([...sdk.state.flagged]).toEqual([]);
        });
      });

      when('[t3] the head was served more than 5 min before the ask', () => {
        const sdk = genSdkFake({
          servedAt: SERVED_AT,
          served: 'held',
          fault: null,
        });
        const report = useThen('it reports', () =>
          runObserve({
            sdk,
            tokens: TOKENS_MISS,
            sentAt: asIsoTimeStamp('2026-12-25T10:06:00.000Z'),
          }),
        );
        then('it is cold: an idle miss never counts', () => {
          expect(report.warm).toEqual(false);
          expect(sdk.state.counts).toEqual({ misses: 0, reads: 0 });
        });
      });
    },
  );

  // .why = case=8 — a burst fired before any cache existed. the first reply to
  //        land serves the head, but its siblings were already in flight: their
  //        misses are cold, and a host that caches is never flagged by them
  given(
    '[case3] a cold burst: every ask sent before any serve of its head',
    () => {
      when('[t0] replies land as cold miss, miss, miss, read', () => {
        const sentAtBurst = asIsoTimeStamp('2026-12-25T09:00:00.000Z');
        const sdk = genSdkFake({ servedAt: null, served: 'real', fault: null });
        const scene = useThen('each reports', async () => {
          const warms: boolean[] = [];
          for (const tokens of [
            TOKENS_MISS,
            TOKENS_MISS,
            TOKENS_MISS,
            TOKENS_READ,
          ])
            warms.push(
              (await runObserve({ sdk, tokens, sentAt: sentAtBurst })).warm,
            ); // .note = in turn: the landing order is the case
          return { warms };
        });
        then(
          'no reply is warm: each was sent before the head was served',
          () => {
            expect(scene.warms).toEqual([false, false, false, false]);
          },
        );
        then('no miss is counted, and the host is never flagged', () => {
          expect(sdk.state.counts.misses).toEqual(0);
          expect([...sdk.state.flagged]).toEqual([]);
        });
      });
    },
  );

  given('[case4] a warm read', () => {
    when('[t0] the host reads the head', () => {
      const sdk = genSdkFake({
        servedAt: SERVED_AT,
        served: 'held',
        fault: null,
      });
      const report = useThen('it reports', () =>
        runObserve({ sdk, tokens: TOKENS_READ, sentAt: SENT_AT_WARM }),
      );
      then('the report a caller reads on a cache read matches snapshot', () => {
        expect(report).toMatchSnapshot();
      });
      then('the report holds the family, the counts, and the hit', () => {
        expect(report).toEqual({
          family: FAMILY,
          tokens: { prompt: 13600, cached: 13568 },
          hit: 1,
          warm: true,
          flagged: null,
          recorded: true,
        });
      });
    });
  });

  // .why = the reply is served and billed before the observer runs; a fault of
  //        this machine's disk must not cost the caller the reply
  given('[case5] a disk that cannot hold the records', () => {
    const FAULTS = [
      {
        description: 'the records lost every race',
        fault: new CacheRecordsContendedError('lost every race'),
      },
      {
        description: 'the disk is full',
        fault: Object.assign(new Error('ENOSPC: no space'), { code: 'ENOSPC' }),
      },
    ];
    FAULTS.map((thisFault) =>
      when(`[t0] ${thisFault.description}`, () => {
        const sdk = genSdkFake({
          servedAt: SERVED_AT,
          served: 'held',
          fault: thisFault.fault,
        });
        const report = useThen('it still reports', () =>
          runObserve({ sdk, tokens: TOKENS_MISS, sentAt: SENT_AT_WARM }),
        );
        then('the reply is reported, with `recorded: false`', () => {
          expect(report.recorded).toEqual(false);
          expect(report.tokens).toEqual(TOKENS_MISS);
        });
        then('it claims no warmth and flags no host', () => {
          expect(report.warm).toEqual(false);
          expect(report.flagged).toEqual(null);
        });
        then(
          'the report a caller reads on a disk fault matches snapshot',
          () => {
            expect(report).toMatchSnapshot();
          },
        );
      }),
    );

    when('[t1] an error that is not a disk fault', () => {
      const sdk = genSdkFake({
        servedAt: SERVED_AT,
        served: 'held',
        fault: new MalfunctionError('a defect in the code'),
      });
      const scene = useThen('it fails loud', async () => ({
        error: await getError(
          runObserve({ sdk, tokens: TOKENS_MISS, sentAt: SENT_AT_WARM }),
        ),
      }));
      then('it rethrows, untouched', () => {
        expect(scene.error).toBeInstanceOf(MalfunctionError);
        expect(scene.error.message).toContain('a defect in the code');
      });
    });
  });
});

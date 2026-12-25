import { SimpleCacheConditionError } from 'simple-on-disk-cache';
import { getError, given, then, useThen, when } from 'test-fns';

import { CacheRecordsContendedError } from '../../domain.objects/CacheRecordsContendedError';
import { setCacheRecordReduced } from './setCacheRecordReduced';

const KEY = 'openrouter.cache-reads.model_test_tag_host';
const EXPIRATION = { minutes: 5 };

/**
 * .what = a reducer that appends one mark to a list of marks
 * .why = each call is visible in the value, so a lost or doubled write shows
 */
const reduceAppend = (prior: string | undefined): string =>
  JSON.stringify([...(prior ? (JSON.parse(prior) as string[]) : []), 'mark']); // .note = the fixture writes only string arrays. removal: none — a test reducer over its own value

/**
 * .what = a fake disk whose writes lose a compare-and-set race a fixed number of times
 * .why = a lost race cannot be caused on demand against a real disk; this one
 *        loses on cue, so each branch of the reduce is proven deterministically
 *
 * .note = deliberate mutation: the fake stands in for a disk, so it holds state
 */
const genCacheFake = (input: { racesLost: number; value: string | null }) => {
  const state = {
    value: input.value ?? undefined,
    racesLeft: input.racesLost,
    writes: 0,
    expirations: [] as unknown[],
  };
  return {
    state,
    version: async () => (state.value === undefined ? undefined : 'v1'),
    get: async () => state.value,
    set: async (
      key: string,
      value: string | undefined | Promise<string | undefined>,
      options?: { expiration?: unknown },
    ) => {
      if (state.racesLeft > 0) {
        state.racesLeft -= 1;
        throw new SimpleCacheConditionError('the version did not match', {
          key,
          condition: { version: null },
          found: 'v-other',
        });
      }
      state.value = await value;
      state.writes += 1;
      state.expirations.push(options?.expiration);
    },
  };
};

describe('setCacheRecordReduced', () => {
  given('[case1] a disk with no contention', () => {
    when('[t0] an absent entry is reduced', () => {
      const cache = genCacheFake({ racesLost: 0, value: null });
      const scene = useThen('it writes', async () => ({
        written: await setCacheRecordReduced(
          {
            key: KEY,
            reduce: reduceAppend,
            expiration: EXPIRATION,
            triesMax: 3,
          },
          { cache },
        ),
      }));
      then('the reduce saw no prior value, and wrote once', () => {
        expect(JSON.parse(scene.written)).toEqual(['mark']);
        expect(cache.state.writes).toEqual(1);
      });
      then('the write carries the expiration it was given', () => {
        expect(cache.state.expirations).toEqual([EXPIRATION]);
      });
    });

    when('[t1] a present entry is reduced', () => {
      const cache = genCacheFake({
        racesLost: 0,
        value: JSON.stringify(['prior']),
      });
      const scene = useThen('it writes', async () => ({
        written: await setCacheRecordReduced(
          {
            key: KEY,
            reduce: reduceAppend,
            expiration: EXPIRATION,
            triesMax: 3,
          },
          { cache },
        ),
      }));
      then('the reduce saw the prior value', () => {
        expect(JSON.parse(scene.written)).toEqual(['prior', 'mark']);
      });
    });
  });

  given('[case2] a disk where the reduce loses two races', () => {
    when('[t0] the bound allows three tries', () => {
      const cache = genCacheFake({ racesLost: 2, value: null });
      const scene = useThen('it writes on the third', async () => ({
        written: await setCacheRecordReduced(
          {
            key: KEY,
            reduce: reduceAppend,
            expiration: EXPIRATION,
            triesMax: 3,
          },
          { cache },
        ),
      }));
      then('it lands once, never doubled', () => {
        expect(JSON.parse(scene.written)).toEqual(['mark']);
        expect(cache.state.writes).toEqual(1);
      });
    });
  });

  given('[case3] a disk where the reduce loses every race', () => {
    when('[t0] the bound runs out', () => {
      const cache = genCacheFake({ racesLost: 5, value: null });
      const scene = useThen('it fails loud', async () => ({
        error: await getError(
          setCacheRecordReduced(
            {
              key: KEY,
              reduce: reduceAppend,
              expiration: EXPIRATION,
              triesMax: 3,
            },
            { cache },
          ),
        ),
      }));
      then(
        'it is the named contention error, so one caller may allowlist it',
        () => {
          expect(scene.error).toBeInstanceOf(CacheRecordsContendedError);
        },
      );
      then('it wrote no value', () => {
        expect(cache.state.writes).toEqual(0);
      });
      then('the message matches snapshot', () => {
        expect(scene.error.message).toMatchSnapshot();
      });
    });
  });
});

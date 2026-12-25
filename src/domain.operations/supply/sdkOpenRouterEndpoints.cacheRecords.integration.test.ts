import { now } from 'iso-time';
import { given, then, useThen, when } from 'test-fns';

import { asCacheReadCounts } from './asCacheReadCounts';
import { asOpenRouterEndpointCacheKey } from './asOpenRouterEndpointCacheKey';
import { asServedFamilies } from './asServedFamilies';
import { cacheOpenRouterOnDisk } from './cacheOpenRouterOnDisk';
import { sdkOpenRouterEndpoints } from './sdkOpenRouterEndpoints';

/**
 * .what = a model id this run alone writes to, so no real model's records are touched
 * .why = the records live in the machine's shared disk cache
 */
const MODEL = `test/cache-records-${Date.now().toString(36)}`;
const FAMILY = 'fam_00000000000000000000000000000000';

/**
 * .what = the disk key of one record of one host
 * .why = the corrupt-record cases plant a raw value under the same key the sdk reads
 */
const asRecordKey = (input: { read: string; tag: string }) =>
  asOpenRouterEndpointCacheKey({
    read: input.read,
    model: MODEL,
    tag: input.tag,
  });

/**
 * .what = a host's read counts, read straight from the disk
 * .why = the sdk offers no count read; prod never needs one, so the test reads the store
 */
const getCountsFromDisk = async (input: { tag: string }) =>
  asCacheReadCounts({
    cached: await cacheOpenRouterOnDisk.get(
      asRecordKey({ read: 'cache-reads', tag: input.tag }),
      { consistency: 'source-first' },
    ),
  });

describe('sdkOpenRouterEndpoints.cacheRecords', () => {
  given('[case1] the served record', () => {
    when('[t0] a head is served on a host', () => {
      const scene = useThen('it is recorded', async () => {
        const at = now({ precision: 'milli.x10^-3' });
        const before = await sdkOpenRouterEndpoints.getOneServedAt({
          model: MODEL,
          tag: 'host-a',
          family: FAMILY,
        });
        await sdkOpenRouterEndpoints.setOneServedAt({
          model: MODEL,
          tag: 'host-a',
          family: FAMILY,
          at,
        });
        const after = await sdkOpenRouterEndpoints.getOneServedAt({
          model: MODEL,
          tag: 'host-a',
          family: FAMILY,
        });
        const otherHost = await sdkOpenRouterEndpoints.getOneServedAt({
          model: MODEL,
          tag: 'host-b',
          family: FAMILY,
        });
        await sdkOpenRouterEndpoints.setOneServedAt({
          model: MODEL,
          tag: 'host-a',
          family: FAMILY,
          at: now({ precision: 'milli.x10^-3' }),
        });
        const afterAgain = await sdkOpenRouterEndpoints.getOneServedAt({
          model: MODEL,
          tag: 'host-a',
          family: FAMILY,
        });
        return { before, after, afterAgain, otherHost, at };
      });

      then(
        'it is absent before, holds the serve after, and only on that host',
        () => {
          expect(scene.before).toEqual(null);
          expect(scene.after).toEqual(scene.at);
          expect(scene.otherHost).toEqual(null);
        },
      );

      // .why = a fan sibling sent after the first serve still reads warm once a later sibling lands
      then('a second serve inside the window keeps the first', () => {
        expect(scene.afterAgain).toEqual(scene.at);
      });
    });

    // .why = one record per host holds every family; a host that serves many
    //        families must not grow its record without bound
    when('[t1] seventy families are served on one host', () => {
      const scene = useThen('each is recorded', async () => {
        for (let at = 0; at < 70; at += 1)
          await sdkOpenRouterEndpoints.setOneServedAt({
            model: MODEL,
            tag: 'host-many',
            family: `fam_${at.toString(16).padStart(32, '0')}`,
            at: now({ precision: 'milli.x10^-3' }),
          }); // .note = in turn: each serve is newer than the last
        const raw = await cacheOpenRouterOnDisk.get(
          asRecordKey({ read: 'served', tag: 'host-many' }),
          { consistency: 'source-first' },
        );
        const newest = await sdkOpenRouterEndpoints.getOneServedAt({
          model: MODEL,
          tag: 'host-many',
          family: `fam_${(69).toString(16).padStart(32, '0')}`,
        });
        return { families: asServedFamilies({ cached: raw }), newest };
      });

      then('the record holds at most 64 families', () => {
        expect(Object.keys(scene.families).length).toBeLessThanOrEqual(64);
      });
      then('the newest serve is kept', () => {
        expect(scene.newest).not.toEqual(null);
      });
    });
  });

  given('[case2] the read counts', () => {
    when('[t0] a miss, a read, and a miss are added', () => {
      const scene = useThen('they round-trip', async () => {
        const none = await getCountsFromDisk({ tag: 'host-a' });
        const afterMiss =
          await sdkOpenRouterEndpoints.setOneCacheReadCountAdded({
            model: MODEL,
            tag: 'host-a',
            outcome: 'miss',
          });
        const afterRead =
          await sdkOpenRouterEndpoints.setOneCacheReadCountAdded({
            model: MODEL,
            tag: 'host-a',
            outcome: 'read',
          });
        const afterSecondMiss =
          await sdkOpenRouterEndpoints.setOneCacheReadCountAdded({
            model: MODEL,
            tag: 'host-a',
            outcome: 'miss',
          });
        const final = await getCountsFromDisk({ tag: 'host-a' });
        return { none, afterMiss, afterRead, afterSecondMiss, final };
      });

      then('each add lands, and the disk holds the last', () => {
        expect(scene).toEqual({
          none: { misses: 0, reads: 0 },
          afterMiss: { misses: 1, reads: 0 },
          afterRead: { misses: 1, reads: 1 },
          afterSecondMiss: { misses: 2, reads: 1 },
          final: { misses: 2, reads: 1 },
        });
      });
    });

    // .why = a fan's warm misses land at once; a plain read, add, write would
    //        let them overwrite each other, and the flag would never fire.
    //        twelve is wider than the vision's measured fans (8, 9 lanes)
    when('[t1] twelve misses are added at once', () => {
      const scene = useThen('every add lands', async () => {
        const counts = await Promise.all(
          Array.from({ length: 12 }, () =>
            sdkOpenRouterEndpoints.setOneCacheReadCountAdded({
              model: MODEL,
              tag: 'host-race',
              outcome: 'miss',
            }),
          ),
        );
        const final = await getCountsFromDisk({ tag: 'host-race' });
        return {
          misses: counts.map((c) => c.misses).sort((a, b) => a - b),
          final,
        };
      });

      then('each add saw its own count, and none was lost', () => {
        expect(scene.misses).toEqual(
          Array.from({ length: 12 }, (_, at) => at + 1),
        );
        expect(scene.final).toEqual({ misses: 12, reads: 0 });
      });
    });
  });

  // .why = a corrupt record never refuses an ask, never reads as warm, never
  //        reads as flagged — proven on the real store, never a fake
  given('[case3] unreadable records on disk', () => {
    const RAWS = [
      { description: 'not json', raw: 'garbage{' },
      { description: 'json of a wrong shape', raw: JSON.stringify({ n: 'x' }) },
    ];
    RAWS.map((thisRaw) =>
      when(`[t0] each record is ${thisRaw.description}`, () => {
        const tag = `host-corrupt-${RAWS.indexOf(thisRaw)}`;
        const scene = useThen('each is read', async () => {
          for (const read of ['cache-reads', 'cache-flagged', 'served'])
            await cacheOpenRouterOnDisk.set(
              asRecordKey({ read, tag }),
              thisRaw.raw,
              {
                expiration: { minutes: 5 },
              },
            );
          return {
            servedAt: await sdkOpenRouterEndpoints.getOneServedAt({
              model: MODEL,
              tag,
              family: FAMILY,
            }),
            flagged: await sdkOpenRouterEndpoints.getAllCacheFlaggedTags({
              model: MODEL,
              tags: [tag],
            }),
            added: await sdkOpenRouterEndpoints.setOneCacheReadCountAdded({
              model: MODEL,
              tag,
              outcome: 'miss',
            }),
          };
        });

        then(
          'it reads as never served, unflagged, and the next miss counts as the first',
          () => {
            expect(scene).toEqual({
              servedAt: null,
              flagged: [],
              added: { misses: 1, reads: 0 },
            });
          },
        );
      }),
    );
  });

  given('[case4] the flag', () => {
    when('[t0] one host is flagged', () => {
      const scene = useThen('it is recorded', async () => {
        await sdkOpenRouterEndpoints.setCacheFlaggedTag({
          model: MODEL,
          tag: 'host-a',
        });
        return {
          flagged: await sdkOpenRouterEndpoints.getAllCacheFlaggedTags({
            model: MODEL,
            tags: ['host-a', 'host-b'],
          }),
        };
      });

      then('only that host reads as flagged', () => {
        expect(scene.flagged).toEqual(['host-a']);
      });
    });

    when('[t1] the flag is dropped', () => {
      const scene = useThen('it is cleared', async () => {
        await sdkOpenRouterEndpoints.setCacheFlaggedTag({
          model: MODEL,
          tag: 'host-c',
        });
        await sdkOpenRouterEndpoints.delCacheFlaggedTag({
          model: MODEL,
          tag: 'host-c',
        });
        return {
          flagged: await sdkOpenRouterEndpoints.getAllCacheFlaggedTags({
            model: MODEL,
            tags: ['host-c'],
          }),
        };
      });

      then('the host reads as unflagged', () => {
        expect(scene.flagged).toEqual([]);
      });
    });
  });
});

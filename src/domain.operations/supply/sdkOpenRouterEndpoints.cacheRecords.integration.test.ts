import { now } from 'iso-time';
import { given, then, useThen, when } from 'test-fns';

import { asCacheEvidence } from './asCacheEvidence';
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
 * .what = a host's evidence record, read straight from the disk
 * .why = the sdk offers no evidence read; prod never needs one, so the test reads the store
 */
const getEvidenceFromDisk = async (input: { tag: string }) =>
  asCacheEvidence({
    cached: await cacheOpenRouterOnDisk.get(
      asRecordKey({ read: 'cache-evidence', tag: input.tag }),
      { consistency: 'source-first' },
    ),
  });

/**
 * .what = adds one outcome to a host's evidence, now
 * .why = each case adds outcomes on the real store; only the tag and the outcome vary
 */
const addEvidence = (input: { tag: string; outcome: 'miss' | 'read' }) =>
  sdkOpenRouterEndpoints.setOneCacheEvidenceAdded({
    model: MODEL,
    tag: input.tag,
    outcome: input.outcome,
    at: now({ precision: 'milli.x10^-3' }),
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

  given('[case2] the evidence record', () => {
    when('[t0] a miss, a read, and a miss are added', () => {
      const scene = useThen('they round-trip', async () => {
        const none = await getEvidenceFromDisk({ tag: 'host-a' });
        const afterMiss = await addEvidence({ tag: 'host-a', outcome: 'miss' });
        const afterRead = await addEvidence({ tag: 'host-a', outcome: 'read' });
        const afterSecondMiss = await addEvidence({
          tag: 'host-a',
          outcome: 'miss',
        });
        const final = await getEvidenceFromDisk({ tag: 'host-a' });
        return { none, afterMiss, afterRead, afterSecondMiss, final };
      });

      then(
        'each add lands, and a read beside two misses leaves no flag',
        () => {
          expect(scene.none).toMatchObject({ misses: 0, reads: 0 });
          expect([
            scene.afterMiss.flagged,
            scene.afterRead.flagged,
            scene.afterSecondMiss.flagged,
          ]).toEqual([false, false, false]);
          expect(scene.final).toMatchObject({
            misses: 2,
            reads: 1,
            flaggedUntil: null,
          });
        },
      );
    });

    // .why = a fan's warm misses land at once; a plain read, add, write would
    //        let them overwrite each other, and the flag would never fire.
    //        twelve is wider than the vision's measured fans (8, 9 lanes)
    when('[t1] twelve misses are added at once', () => {
      const scene = useThen('every add lands', async () => {
        await Promise.all(
          Array.from({ length: 12 }, () =>
            addEvidence({ tag: 'host-race', outcome: 'miss' }),
          ),
        );
        return { final: await getEvidenceFromDisk({ tag: 'host-race' }) };
      });

      then('none was lost, and the host is flagged', () => {
        expect(scene.final.misses).toEqual(12);
        expect(scene.final.flaggedUntil).not.toEqual(null);
      });
    });

    // .why = the race a separate flag write left open: a read that lands among
    //        two misses at once, across the real store, must leave no flag
    when('[t2] two misses and a read are added at once', () => {
      const scene = useThen('every add lands', async () => {
        await Promise.all([
          addEvidence({ tag: 'host-interleave', outcome: 'miss' }),
          addEvidence({ tag: 'host-interleave', outcome: 'read' }),
          addEvidence({ tag: 'host-interleave', outcome: 'miss' }),
        ]);
        return {
          final: await getEvidenceFromDisk({ tag: 'host-interleave' }),
          flagged: await sdkOpenRouterEndpoints.getAllCacheFlaggedTags({
            model: MODEL,
            tags: ['host-interleave'],
          }),
        };
      });

      then('the counts hold all three, and the host is not flagged', () => {
        expect(scene.final).toMatchObject({
          misses: 2,
          reads: 1,
          flaggedUntil: null,
        });
        expect(scene.flagged).toEqual([]);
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
          for (const read of ['cache-evidence', 'served'])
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
            added: await addEvidence({ tag, outcome: 'miss' }),
            evidence: await getEvidenceFromDisk({ tag }),
          };
        });

        then(
          'it reads as never served, unflagged, and the next miss counts as the first',
          () => {
            expect(scene.servedAt).toEqual(null);
            expect(scene.flagged).toEqual([]);
            expect(scene.added).toEqual({ flagged: false });
            expect(scene.evidence).toMatchObject({ misses: 1, reads: 0 });
          },
        );
      }),
    );
  });

  given('[case4] the flag', () => {
    when('[t0] two warm misses land on one host, then a read', () => {
      const scene = useThen('it is recorded', async () => {
        await addEvidence({ tag: 'host-flag', outcome: 'miss' });
        await addEvidence({ tag: 'host-flag', outcome: 'miss' });
        const flaggedAfterMisses =
          await sdkOpenRouterEndpoints.getAllCacheFlaggedTags({
            model: MODEL,
            tags: ['host-flag', 'host-other'],
          });
        await addEvidence({ tag: 'host-flag', outcome: 'read' });
        const flaggedAfterRead =
          await sdkOpenRouterEndpoints.getAllCacheFlaggedTags({
            model: MODEL,
            tags: ['host-flag'],
          });
        return { flaggedAfterMisses, flaggedAfterRead };
      });

      then('only that host reads as flagged', () => {
        expect(scene.flaggedAfterMisses).toEqual(['host-flag']);
      });
      then('the read clears it, read back from disk', () => {
        expect(scene.flaggedAfterRead).toEqual([]);
      });
    });
  });
});

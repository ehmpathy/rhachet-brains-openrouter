import { ConstraintError } from 'helpful-errors';
import { genContextBrainSupplier } from 'rhachet';
import { getSdkCredsFromBrainSupplies } from 'rhachet/brains';
import { given, then, useThen, when } from 'test-fns';
import { z } from 'zod';

import type { HostFault } from '../../domain.objects/HostFault';
import type { SupplyReport } from '../../domain.objects/SupplyReport';
import { sdkOpenRouterEndpoints } from '../supply/sdkOpenRouterEndpoints';
import type { BrainSuppliesOpenRouter } from './BrainAtom.config';
import { genBrainAtom } from './genBrainAtom';

const context = genContextBrainSupplier<'openrouter', BrainSuppliesOpenRouter>(
  'openrouter',
  { creds: { keyrack: { owner: 'ehmpath', env: 'test' } } },
);

const MODEL_DEEPSEEK_FLASH = 'deepseek/deepseek-v4.1-flash';

/**
 * .what = the openrouter api key, from the test keyrack
 * .why = case3 reads the live endpoint table to check the listed cache rates
 */
const getApiKey = async (): Promise<string> => {
  const creds = await getSdkCredsFromBrainSupplies({
    creds: { keyrack: { owner: 'ehmpath', env: 'test' } },
    keys: ['OPENROUTER_API_KEY'],
  });
  const apiKey = creds.OPENROUTER_API_KEY;
  if (!apiKey)
    throw new ConstraintError('OPENROUTER_API_KEY required for this test', {
      hint: 'run: rhx keyrack unlock --owner ehmpath --env test',
    });
  return apiKey;
};

const outputSchema = z.object({ content: z.string() });

/**
 * .what = a fan's prompt: one long head every partition shares, then its own tail
 * .why = the family is named by the head; the tail is what a partition varies.
 *        the run id keeps this run's head apart from any prior run's warm record
 *
 * .note = ~13k tokens of head, past every host's minimum cache prefix
 */
const RUN_ID = Date.now().toString(36);
const HEAD = `run ${RUN_ID}. ${'the surfer paddles out past the break and waits for a set. '.repeat(1100)}`;
const genPrompt = (input: { lane: string }) =>
  `${HEAD}\n\nreply with the single word: ${input.lane}`;

/**
 * .what = reads the supply report the atom puts beside rhachet's declared output fields
 * .why = `supply` is not on rhachet's BrainOutput type, until rhachet declares a slot
 */
const asSupply = (output: unknown): SupplyReport =>
  (output as { supply: SupplyReport }).supply; // .note = supply rides beside the declared fields. removal: when rhachet's BrainOutput declares a supply slot, read it with no cast

/**
 * .what = the host that served, and the rank the ask met
 * .why = the family's promise is one rank, so one host, for every ask
 */
const asServed = (supply: SupplyReport) => ({
  tag: supply.attempts.at(-1)?.tag ?? null,
  rank: (supply.choice?.ranked ?? []).map((row) => row.tag).join(' > '),
});

/**
 * .what = the faults a walk may step past on its way to a host that serves, each one named
 * .why = every fault the floor walk records — never a choice the caller did not make.
 *        a `Record` over `HostFault`, so a fault added to the walk fails to compile here
 *        rather than turn this live suite red on a documented fault
 */
const FAULTS_STEPPED_PAST = {
  throttled: true,
  refused: true,
  failed: true,
  prose: true,
  empty: true,
  'body-cut': true,
  stalled: true,
} satisfies Record<HostFault, true>;
const OUTCOMES_STEPPED_PAST: string[] = Object.keys(FAULTS_STEPPED_PAST);

/**
 * .what = the faults that quarantine a host from json asks on this machine
 * .why = prose or a 0-char reply where json is owed (F31, #24): a fan fired after
 *        the warm-up skips that host
 */
const FAULTS_QUARANTINED: HostFault[] = ['prose', 'empty'];

/**
 * .what = the host a fan fired after this warm-up goes to first
 * .why = the rank head, unless the warm-up quarantined it — then the fan goes
 *        first to the next host the warm-up tried
 */
const asFanHeadAfter = (input: { warmup: SupplyReport }): string | null =>
  input.warmup.attempts.find(
    (attempt) =>
      attempt.outcome === 'served' ||
      !FAULTS_QUARANTINED.includes(attempt.outcome),
  )?.tag ?? null;

/**
 * .what = one ask on an atom, with a lane that varies the prompt's tail
 * .why = every case fans the same head; the reply and its supply are both read
 */
const genAsk =
  (input: { atom: ReturnType<typeof genBrainAtom>; suffix: string }) =>
  async (lane: { lane: string }) => {
    const result = await input.atom.ask(
      {
        role: {},
        prompt: genPrompt({ lane: `${lane.lane}${input.suffix}` }),
        schema: { output: outputSchema },
      },
      context,
    );
    return { supply: asSupply(result), tokens: result.metrics.size.tokens };
  };

describe('genBrainAtom.cache.integration', () => {
  jest.setTimeout(180000);

  // .why = case=1 — one ask warms the head, then a fan fires at once; every ask
  //        meets one rank and goes first to one host
  given('[case1] a json fan on flash with `cache`, warmed first', () => {
    const atom = genBrainAtom({
      slug: 'openrouter/deepseek/flash/floor&speed=min50tps&privacy=full&cache',
    });

    when('[t0] one ask warms the head, then three fire at once', () => {
      const scene = useThen('every ask answers', async () => {
        const ask = genAsk({ atom, suffix: '' });
        const warmup = await ask({ lane: 'pong' });
        const fan = await Promise.all(
          ['ping', 'pang', 'pung'].map((lane) => ask({ lane })),
        );
        return { warmup, fan };
      });

      then('every ask is one family', () => {
        const families = [scene.warmup, ...scene.fan].map(
          (r) => r.supply.cache.family,
        );
        expect(new Set(families).size).toEqual(1);
      });

      then('every ask meets one rank', () => {
        const ranks = [scene.warmup, ...scene.fan].map(
          (r) => asServed(r.supply).rank,
        );
        expect(new Set(ranks).size).toEqual(1);
      });

      then(
        'every fan ask goes first to one host, the head the warm-up left',
        () => {
          const tagHead = asFanHeadAfter({ warmup: scene.warmup.supply });
          for (const reply of scene.fan)
            expect(reply.supply.attempts[0]?.tag).toEqual(tagHead);
        },
      );

      then(
        'an ask the head did not serve stepped past a throttle, a failure, or prose — never a choice',
        () => {
          for (const reply of [scene.warmup, ...scene.fan])
            for (const attempt of reply.supply.attempts.slice(0, -1))
              expect(OUTCOMES_STEPPED_PAST).toContain(attempt.outcome);
        },
      );

      then('each reply reports the cached count the metrics bill', () => {
        for (const reply of [scene.warmup, ...scene.fan]) {
          expect(reply.supply.cache.tokens.cached).toEqual(
            reply.tokens.cache.get,
          );
          expect(reply.supply.cache.recorded).toEqual(true);
        }
      });

      // .why = `cache` admits a host that LISTS a read; on a machine that has not
      //        yet seen it read none, it may serve. the contract is a read, or the
      //        flag that removes the host (case=5) — never a silent miss. a miss
      //        is what the observer counts: `cached === 0`
      then(
        "the fan asks on the warm-up's host are warm, and one reads the head or the host is flagged",
        () => {
          const tagWarmup = asServed(scene.warmup.supply).tag;
          const onHost = scene.fan.filter(
            (r) => asServed(r.supply).tag === tagWarmup,
          );
          // .why = with no fan ask on the warm-up's host, the warm and read
          //        checks below would never run; that is a miss of the case, not a pass
          expect(onHost.length).toBeGreaterThan(0);
          for (const reply of onHost)
            expect(reply.supply.cache.warm).toEqual(true);
          const readSome = onHost.some((r) => r.supply.cache.tokens.cached > 0);
          const flagged = scene.fan.some(
            (r) => r.supply.cache.flagged === tagWarmup,
          );
          const isSilentMiss = onHost.length > 0 && !readSome && !flagged;
          expect({
            onHost: onHost.length,
            readSome,
            flagged,
            isSilentMiss,
          }).toEqual(expect.objectContaining({ isSilentMiss: false }));
        },
      );

      then('the warm-up is cold', () => {
        expect(scene.warmup.supply.cache.warm).toEqual(false);
      });
    });
  });

  // .why = case=3 — the default head is excluded by a promise; the family falls
  //        back to one host, together
  given(
    '[case2] a family whose head host is excluded: floor&precision=fp8',
    () => {
      const atom = genBrainAtom({
        slug: 'openrouter/deepseek/flash/floor&precision=fp8',
      });

      when('[t0] two asks of one family, in turn', () => {
        const scene = useThen('both answer', async () => {
          const ask = genAsk({ atom, suffix: '-fp8' });
          return {
            first: (await ask({ lane: 'pong' })).supply,
            second: (await ask({ lane: 'ping' })).supply,
          };
        });

        then('both meet one rank, and go first to one host', () => {
          expect(asServed(scene.second).rank).toEqual(
            asServed(scene.first).rank,
          );
          expect(scene.second.attempts[0]?.tag).toEqual(
            asFanHeadAfter({ warmup: scene.first }),
          );
        });

        then('the funnel names the promise that excluded the head', () => {
          expect(scene.first.choice?.funnel.map((f) => f.promise)).toContain(
            'precision=fp8',
          );
        });
      });
    },
  );

  // .why = Q9 — the live catalog lists a cache-read rate, and the cast reads it
  given('[case3] the live endpoint table of flash', () => {
    when('[t0] read', () => {
      const scene = useThen('it lists endpoints', async () => ({
        endpoints: await sdkOpenRouterEndpoints.getAllForModel({
          model: MODEL_DEEPSEEK_FLASH,
          apiKey: await getApiKey(),
        }),
      }));

      then('at least one host lists a cache read below its input rate', () => {
        const cacheable = scene.endpoints.filter(
          (e) =>
            e.priceCacheReadUsdPerToken !== null &&
            e.priceCacheReadUsdPerToken < e.pricePromptUsdPerToken,
        );
        expect(cacheable.length).toBeGreaterThan(0);
      });
    });
  });

  // .why = case=1 [t3] — the default slug, no `cache`: the cheapest host, one
  //        per family. it promises one host, never a read
  given('[case4] a json fan on the bare tier slug, warmed first', () => {
    const atom = genBrainAtom({ slug: 'openrouter/deepseek/flash' });

    when('[t0] one ask warms the head, then two fire at once', () => {
      const scene = useThen('every ask answers', async () => {
        const ask = genAsk({ atom, suffix: '-bare' });
        const warmup = await ask({ lane: 'pong' });
        const fan = await Promise.all(
          ['ping', 'pang'].map((lane) => ask({ lane })),
        );
        return { warmup, fan };
      });

      then('every ask is one family, under the default promises', () => {
        const families = [scene.warmup, ...scene.fan].map(
          (r) => r.supply.cache.family,
        );
        expect(new Set(families).size).toEqual(1);
        expect(
          scene.warmup.supply.choice?.funnel.map((f) => f.promise),
        ).not.toContain('cache — lists a read below input');
      });

      then(
        'every fan ask goes first to one host, the head the warm-up left',
        () => {
          const tagHead = asFanHeadAfter({ warmup: scene.warmup.supply });
          for (const reply of scene.fan)
            expect(reply.supply.attempts[0]?.tag).toEqual(tagHead);
        },
      );

      then('each reply reports the cached count the metrics bill', () => {
        for (const reply of [scene.warmup, ...scene.fan])
          expect(reply.supply.cache.tokens.cached).toEqual(
            reply.tokens.cache.get,
          );
      });
    });
  });
});

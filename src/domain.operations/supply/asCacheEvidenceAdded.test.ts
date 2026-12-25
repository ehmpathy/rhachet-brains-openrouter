import { addDuration, asIsoTimeStamp, type IsoTimeStamp } from 'iso-time';
import { given, then, when } from 'test-fns';

import { asCacheEvidence } from './asCacheEvidence';
import { asCacheEvidenceAdded } from './asCacheEvidenceAdded';

const T0 = asIsoTimeStamp('2026-12-25T10:00:00.000Z');
const WINDOW = { minutes: 5 };
const FLAG_FOR = { days: 7 };

/**
 * .what = the evidence after each reply lands in turn, one second apart
 * .why = each case is a sequence of outcomes; the record is what the reduce leaves
 */
const asEvidenceAfter = (input: {
  outcomes: ('miss' | 'read')[];
  start: IsoTimeStamp;
  prior?: string;
}) =>
  asCacheEvidence({
    cached: input.outcomes.reduce<string | undefined>(
      (prior, outcome, index) =>
        asCacheEvidenceAdded({
          prior,
          outcome,
          at: addDuration(input.start, { seconds: index }),
          window: WINDOW,
          flagFor: FLAG_FOR,
        }),
      input.prior,
    ),
  });

/**
 * .what = every order of a list
 * .why = the flag must follow the evidence, never the order replies land in
 */
const asPermutations = <T>(items: T[]): T[][] =>
  items.length <= 1
    ? [items]
    : items.flatMap((item, at) =>
        asPermutations([...items.slice(0, at), ...items.slice(at + 1)]).map(
          (rest) => [item, ...rest],
        ),
      );

describe('asCacheEvidenceAdded', () => {
  given('[case1] two warm misses and no read', () => {
    when('[t0] they land', () => {
      const evidence = asEvidenceAfter({
        outcomes: ['miss', 'miss'],
        start: T0,
      });
      then('the host is flagged for 7 days from the second', () => {
        expect(evidence.flaggedUntil).toEqual(
          addDuration(addDuration(T0, { seconds: 1 }), FLAG_FOR),
        );
      });
    });
  });

  // .why = the race a separate flag write left open: a read that lands beside
  //        two misses, in any order, must leave no flag
  given('[case2] two warm misses and one read, in every order', () => {
    asPermutations<'miss' | 'read'>(['miss', 'miss', 'read']).map((order) =>
      when(`[t0] they land as ${order.join(', ')}`, () => {
        const evidence = asEvidenceAfter({ outcomes: order, start: T0 });
        then('the host ends unflagged, and the counts hold all three', () => {
          expect(evidence.flaggedUntil).toEqual(null);
          expect({ misses: evidence.misses, reads: evidence.reads }).toEqual({
            misses: 2,
            reads: 1,
          });
        });
      }),
    );
  });

  given('[case3] a flagged host', () => {
    const flagged = asCacheEvidenceAdded({
      prior: asCacheEvidenceAdded({
        prior: undefined,
        outcome: 'miss',
        at: T0,
        window: WINDOW,
        flagFor: FLAG_FOR,
      }),
      outcome: 'miss',
      at: T0,
      window: WINDOW,
      flagFor: FLAG_FOR,
    });
    when('[t0] the counts age out, and one more warm miss lands', () => {
      const evidence = asEvidenceAfter({
        outcomes: ['miss'],
        start: addDuration(T0, { minutes: 10 }),
        prior: flagged,
      });
      then('the counts start over, and the flag keeps its end', () => {
        expect(evidence.misses).toEqual(1);
        expect(evidence.flaggedUntil).toEqual(addDuration(T0, FLAG_FOR));
      });
    });
    when('[t1] a read lands, after the counts age out', () => {
      const evidence = asEvidenceAfter({
        outcomes: ['read'],
        start: addDuration(T0, { hours: 1 }),
        prior: flagged,
      });
      then('the flag clears', () => {
        expect(evidence.flaggedUntil).toEqual(null);
      });
    });
  });

  given('[case4] a corrupt prior record', () => {
    when('[t0] a warm miss lands', () => {
      const evidence = asEvidenceAfter({
        outcomes: ['miss'],
        start: T0,
        prior: JSON.stringify({ misses: 'x' }),
      });
      then(
        'the corrupt record reads as empty, and the miss is the first',
        () => {
          expect(evidence).toEqual({
            misses: 1,
            reads: 0,
            lastAt: T0,
            flaggedUntil: null,
          });
        },
      );
    });
  });
});

import { asIsoTimeStamp } from 'iso-time';

import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { getAllHostCallMarks } from './getAllHostCallMarks';

const AT = asIsoTimeStamp('2026-10-05T15:06:00.000Z');

const TEST_CASES: {
  description: string;
  given: { attempts: FloorAttempt[] };
  expect: { output: { tag: string; bad: boolean }[] };
}[] = [
  {
    description: 'no hops leave no marks',
    given: { attempts: [] },
    expect: { output: [] },
  },
  {
    description:
      'a hop that grades none leaves no mark; the others mark in order',
    given: {
      attempts: [
        { tag: 'a', outcome: 'throttled', observed: null },
        { tag: 'b', outcome: 'refused', observed: null },
        { tag: 'c', outcome: 'served', observed: null },
      ],
    },
    expect: {
      output: [
        { tag: 'a', bad: true },
        { tag: 'c', bad: false },
      ],
    },
  },
];

describe('getAllHostCallMarks', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(
        getAllHostCallMarks({
          attempts: thisCase.given.attempts,
          model: 'm',
          at: AT,
          speedFloorTps: null,
        }).map(({ tag, bad }) => ({ tag, bad })),
      ).toEqual(thisCase.expect.output);
    }),
  );
});

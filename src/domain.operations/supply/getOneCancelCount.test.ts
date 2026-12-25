import type { FloorAttempt } from '../../domain.objects/FloorAttempt';
import { getOneCancelCount } from './getOneCancelCount';

const TEST_CASES: {
  description: string;
  given: { attempts: FloorAttempt[] };
  expect: { output: number };
}[] = [
  {
    description: 'a walk with no attempts counts no cancel',
    given: { attempts: [] },
    expect: { output: 0 },
  },
  {
    description: 'latent, crawl, and stalled hops count, never another failure',
    given: {
      attempts: [
        { tag: 'a', outcome: 'stalled', observed: null },
        { tag: 'b', outcome: 'body-cut', observed: null },
        { tag: 'c', outcome: 'throttled', observed: null },
        { tag: 'd', outcome: 'latent', observed: null },
        { tag: 'e', outcome: 'crawl', observed: null },
        { tag: 'f', outcome: 'served', observed: null },
      ],
    },
    expect: { output: 3 },
  },
];

describe('getOneCancelCount', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(getOneCancelCount(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});

import { asBadCallShare } from './asBadCallShare';

const TEST_CASES = [
  {
    description: 'a host with no record reads 0',
    given: { badDecayed: 0, goodDecayed: 0 },
    expect: { output: 0 },
  },
  {
    description: 'the prior of two good calls holds one bad call to a third',
    given: { badDecayed: 1, goodDecayed: 0 },
    expect: { output: 1 / 3 },
  },
  {
    description: 'good calls dilute the share',
    given: { badDecayed: 1, goodDecayed: 5 },
    expect: { output: 1 / 8 },
  },
  {
    description: 'the share stays under 1 however many bad calls',
    given: { badDecayed: 100, goodDecayed: 0 },
    expect: { output: 100 / 102 },
  },
];

describe('asBadCallShare', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(
        asBadCallShare({
          view: { ...thisCase.given, badWithinWindow: 0, speedsTps: [] },
        }),
      ).toBeCloseTo(thisCase.expect.output, 10);
    }),
  );
});

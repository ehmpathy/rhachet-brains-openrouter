import { asSkippedHosts } from './asSkippedHosts';

describe('asSkippedHosts', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof asSkippedHosts>[0];
    expect: { output: ReturnType<typeof asSkippedHosts> };
  }[] = [
    {
      description: 'each skipped host is named with its reason, in order',
      given: {
        verdicts: [
          { endpoint: { tag: 'a' }, skipped: null },
          {
            endpoint: { tag: 'b' },
            skipped: 'skip: record (observed 2 bad calls in 15 min)',
          },
          {
            endpoint: { tag: 'c' },
            skipped: 'skip: slide (reported p50 100 → 85, −15%)',
          },
        ],
      },
      expect: {
        output: [
          { tag: 'b', why: 'record (observed 2 bad calls in 15 min)' },
          { tag: 'c', why: 'slide (reported p50 100 → 85, −15%)' },
        ],
      },
    },
    {
      description: 'no host skipped: an empty list',
      given: { verdicts: [{ endpoint: { tag: 'a' }, skipped: null }] },
      expect: { output: [] },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asSkippedHosts(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});

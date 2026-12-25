import { asStreamWaitMs } from './asStreamWaitMs';

describe('asStreamWaitMs', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof asStreamWaitMs>[0];
    expect: { output: number };
  }[] = [
    {
      description: 'a fired clock waits 0ms',
      given: {
        isFired: true,
        verdict: { waitMs: 500 },
        nowMs: 1_000,
        boundMs: 10_000,
      },
      expect: { output: 0 },
    },
    {
      description: 'a clock nearer than the bound sets the wait',
      given: {
        isFired: false,
        verdict: { waitMs: 500 },
        nowMs: 1_000,
        boundMs: 10_000,
      },
      expect: { output: 500 },
    },
    {
      description: 'a bound nearer than the clock sets the wait',
      given: {
        isFired: false,
        verdict: { waitMs: 5_000 },
        nowMs: 8_000,
        boundMs: 10_000,
      },
      expect: { output: 2_000 },
    },
    {
      description: 'no clock runs: the bound sets the wait',
      given: {
        isFired: false,
        verdict: { waitMs: null },
        nowMs: 1_000,
        boundMs: 10_000,
      },
      expect: { output: 9_000 },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asStreamWaitMs(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});

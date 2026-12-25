import { asSkipWhy } from './asSkipWhy';

describe('asSkipWhy', () => {
  const TEST_CASES = [
    {
      description: 'a record skip drops its leading label',
      given: { skipped: 'skip: record (observed 2 bad calls in 15 min)' },
      expect: { output: 'record (observed 2 bad calls in 15 min)' },
    },
    {
      description: 'a slide skip drops its leading label',
      given: { skipped: 'skip: slide (reported p50 100 → 85, −15%)' },
      expect: { output: 'slide (reported p50 100 → 85, −15%)' },
    },
    {
      description: 'a reason with no label stays as is',
      given: { skipped: 'record (observed 2 bad calls in 15 min)' },
      expect: { output: 'record (observed 2 bad calls in 15 min)' },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asSkipWhy(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});

import { isNetworkUnreachedError } from './isNetworkUnreachedError';

const asNamedError = (input: { name: string }): Error =>
  Object.assign(new Error('fixture'), { name: input.name });

const TEST_CASES = [
  {
    description: 'a network failure is unreached',
    given: { error: new TypeError('fetch failed') },
    expect: { output: true },
  },
  {
    description: 'a timeout is unreached',
    given: { error: asNamedError({ name: 'TimeoutError' }) },
    expect: { output: true },
  },
  {
    description: 'an abort is unreached',
    given: { error: asNamedError({ name: 'AbortError' }) },
    expect: { output: true },
  },
  {
    description: 'any other error is a defect, never unreached',
    given: { error: new RangeError('bad') },
    expect: { output: false },
  },
  {
    description: 'a thrown non-object is never unreached',
    given: { error: 'TypeError' },
    expect: { output: false },
  },
];

describe('isNetworkUnreachedError', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(isNetworkUnreachedError(thisCase.given)).toEqual(
        thisCase.expect.output,
      );
    }),
  );
});

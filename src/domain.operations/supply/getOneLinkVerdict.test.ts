import { getError, given, then, useThen, when } from 'test-fns';

import { getOneLinkVerdict } from './getOneLinkVerdict';

/**
 * .what = a fake fetch that answers per address: up, down (a network failure), or a bug
 * .why = the link check's contract is how it reads each address's answer; no network
 */
const genFetchFake = (input: {
  openrouter: 'up' | 'down' | 'timeout' | 'bug';
  neutral: 'up' | 'down' | 'timeout' | 'bug';
}): typeof fetch => {
  const asAnswer = async (
    state: 'up' | 'down' | 'timeout' | 'bug',
  ): Promise<Response> => {
    if (state === 'down') throw new TypeError('fetch failed');
    if (state === 'timeout')
      throw Object.assign(new Error('the operation timed out'), {
        name: 'TimeoutError',
      });
    if (state === 'bug') throw new RangeError('a defect, not a network fault');
    return new Response(null, { status: 503 });
  };
  return async (url: Parameters<typeof fetch>[0]) =>
    asAnswer(
      String(url).includes('openrouter.ai') ? input.openrouter : input.neutral,
    );
};

describe('getOneLinkVerdict', () => {
  given('[case1] openrouter answers', () => {
    when('[t0] the neutral host is down too', () => {
      const result = useThen('it checks', async () => ({
        verdict: await getOneLinkVerdict(
          {},
          { fetchFn: genFetchFake({ openrouter: 'up', neutral: 'down' }) },
        ),
      }));
      then('the host is at fault', () => {
        expect(result.verdict).toEqual('host');
      });
    });
  });

  given('[case2] openrouter is unreachable', () => {
    when('[t0] the neutral host answers', () => {
      const result = useThen('it checks', async () => ({
        verdict: await getOneLinkVerdict(
          {},
          { fetchFn: genFetchFake({ openrouter: 'down', neutral: 'up' }) },
        ),
      }));
      then('openrouter is at fault', () => {
        expect(result.verdict).toEqual('openrouter');
      });
    });

    when('[t1] openrouter times out and the neutral host answers', () => {
      const result = useThen('it checks', async () => ({
        verdict: await getOneLinkVerdict(
          {},
          { fetchFn: genFetchFake({ openrouter: 'timeout', neutral: 'up' }) },
        ),
      }));
      then('openrouter is at fault', () => {
        expect(result.verdict).toEqual('openrouter');
      });
    });

    when('[t2] the neutral host is unreachable too', () => {
      const result = useThen('it checks', async () => ({
        verdict: await getOneLinkVerdict(
          {},
          { fetchFn: genFetchFake({ openrouter: 'down', neutral: 'down' }) },
        ),
      }));
      then("the caller's network is at fault", () => {
        expect(result.verdict).toEqual('caller-network');
      });
    });
  });

  given('[case3] the fetch throws an error that is no network fault', () => {
    when('[t0] the link is checked', () => {
      const result = useThen('it rejects', async () => ({
        error: await getError(
          getOneLinkVerdict(
            {},
            { fetchFn: genFetchFake({ openrouter: 'bug', neutral: 'up' }) },
          ),
        ),
      }));
      then('the error is rethrown, never read as down', () => {
        expect(result.error).toBeInstanceOf(RangeError);
      });
    });
  });
});

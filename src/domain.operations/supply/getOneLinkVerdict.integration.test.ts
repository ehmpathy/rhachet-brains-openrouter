import { given, then, useThen, when } from 'test-fns';

import { getOneLinkVerdict } from './getOneLinkVerdict';

/**
 * .what = the link check against the real addresses it reads
 * .why = the unit cases prove the verdict table on a fake fetch; only a real read
 *        proves both addresses answer a keyless HEAD on a healthy link (F23)
 */
describe('getOneLinkVerdict.integration', () => {
  given('[case1] a healthy link to openrouter and the neutral host', () => {
    when('[t0] the link check runs with the real fetch', () => {
      const scene = useThen('it settles', async () => ({
        verdict: await getOneLinkVerdict({}, { fetchFn: fetch }),
      }));

      then('it blames the host, since both layers answer', () => {
        expect(scene.verdict).toEqual('host');
      });
    });
  });

  given('[case2] an address that cannot be reached', () => {
    when('[t0] the fetch is pointed at a closed local port', () => {
      const scene = useThen('it settles', async () => ({
        verdict: await getOneLinkVerdict(
          {},
          {
            // .note = a real fetch to a port no server holds: a real network failure, both reads
            fetchFn: (_url, init) => fetch('http://127.0.0.1:9/', init),
          },
        ),
      }));

      then("it names the caller's own network, and blames no host", () => {
        expect(scene.verdict).toEqual('caller-network');
      });
    });
  });
});

import { given, then, when } from 'test-fns';

import { asDeadline } from './asDeadline';

describe('asDeadline', () => {
  given('[case1] a short wait', () => {
    when('[t0] the deadline is awaited', () => {
      then('it resolves to the deadline mark', async () => {
        const deadline = asDeadline({ waitMs: 5 });
        expect(await deadline.promise).toEqual('deadline');
        deadline.clear();
      });
    });
  });

  given('[case2] a negative wait', () => {
    when('[t0] the deadline races a later promise', () => {
      then('the deadline wins at once', async () => {
        const deadline = asDeadline({ waitMs: -100 });
        const later = new Promise<'later'>((resolve) =>
          setTimeout(() => resolve('later'), 50),
        );
        expect(await Promise.race([deadline.promise, later])).toEqual(
          'deadline',
        );
        deadline.clear();
      });
    });
  });

  given('[case3] a long wait that is cleared', () => {
    when('[t0] the deadline is cleared before it fires', () => {
      then('a later promise wins the race', async () => {
        const deadline = asDeadline({ waitMs: 60_000 });
        deadline.clear();
        const soon = new Promise<'soon'>((resolve) =>
          setTimeout(() => resolve('soon'), 5),
        );
        expect(await Promise.race([deadline.promise, soon])).toEqual('soon');
      });
    });
  });
});

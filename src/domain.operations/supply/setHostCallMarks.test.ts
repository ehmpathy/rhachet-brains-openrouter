import { given, then, when } from 'test-fns';

import { genSupplyRecordFake } from '../../.test/assets/genSupplyRecordFake';
import { setHostCallMarks } from './setHostCallMarks';

describe('setHostCallMarks', () => {
  given('[case1] a throttle, a refusal, and a second throttle', () => {
    when('[t0] the hops are marked', () => {
      then('each throttle marks bad; the refusal leaves no mark', () => {
        const record = genSupplyRecordFake();
        setHostCallMarks(
          {
            model: 'm',
            attempts: [
              { tag: 'a', outcome: 'throttled', observed: null },
              { tag: 'b', outcome: 'refused', observed: null },
              { tag: 'c', outcome: 'throttled', observed: null },
            ],
            speedFloorTps: null,
          },
          record,
        );
        expect(
          record.marks.map(({ tag, bad, speedTps }) => ({
            tag,
            bad,
            speedTps,
          })),
        ).toEqual([
          { tag: 'a', bad: true, speedTps: null },
          { tag: 'c', bad: true, speedTps: null },
        ]);
      });
    });
  });

  given('[case2] no hops', () => {
    when('[t0] the hops are marked', () => {
      then('no mark is written', () => {
        const record = genSupplyRecordFake();
        setHostCallMarks(
          { model: 'm', attempts: [], speedFloorTps: null },
          record,
        );
        expect(record.marks).toEqual([]);
      });
    });
  });
});

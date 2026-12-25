import { given, then, when } from 'test-fns';

import { genSupplyRecordFake } from '../../.test/assets/genSupplyRecordFake';
import { setSupplyLogLines } from './setSupplyLogLines';

describe('setSupplyLogLines', () => {
  given('[case1] two lines', () => {
    when('[t0] the lines are emitted', () => {
      then('each reaches the log as a warn, in order', () => {
        const record = genSupplyRecordFake();
        setSupplyLogLines({ lines: ['one', 'two'] }, record);
        expect(record.lines).toEqual(['one', 'two']);
      });
    });
  });

  given('[case2] no lines', () => {
    when('[t0] the lines are emitted', () => {
      then('the log stays quiet', () => {
        const record = genSupplyRecordFake();
        setSupplyLogLines({ lines: [] }, record);
        expect(record.lines).toEqual([]);
      });
    });
  });
});

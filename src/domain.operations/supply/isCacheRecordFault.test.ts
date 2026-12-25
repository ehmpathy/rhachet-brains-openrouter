import { MalfunctionError } from 'helpful-errors';

import { CacheRecordsContendedError } from '../../domain.objects/CacheRecordsContendedError';
import { isCacheRecordFault } from './isCacheRecordFault';

/**
 * .what = an error shaped as node's fs module throws it
 * .why = the fault is named by `code`
 */
const genFsError = (input: { code: string }) =>
  Object.assign(new Error(`${input.code}: fs fault`), { code: input.code });

describe('isCacheRecordFault', () => {
  const TEST_CASES = [
    {
      description: 'the records contention error is a fault',
      given: new CacheRecordsContendedError('lost every race'),
      expect: true,
    },
    {
      description: 'an unwritable disk is a fault',
      given: genFsError({ code: 'EACCES' }),
      expect: true,
    },
    {
      description: 'a full disk is a fault',
      given: genFsError({ code: 'ENOSPC' }),
      expect: true,
    },
    {
      description: 'a read-only disk is a fault',
      given: genFsError({ code: 'EROFS' }),
      expect: true,
    },
    {
      description: 'a dir deleted under a write is a fault',
      given: genFsError({ code: 'ENOENT' }),
      expect: true,
    },
    {
      description: 'no file handles left is a fault',
      given: genFsError({ code: 'EMFILE' }),
      expect: true,
    },
    {
      description: 'a code no disk fault carries rethrows',
      given: genFsError({ code: 'ECONNRESET' }),
      expect: false,
    },
    {
      description: 'any other malfunction rethrows',
      given: new MalfunctionError('something else broke'),
      expect: false,
    },
    {
      description: 'a non-error rethrows',
      given: 'a string',
      expect: false,
    },
  ];

  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(isCacheRecordFault({ error: thisCase.given })).toEqual(
        thisCase.expect,
      );
    }),
  );
});

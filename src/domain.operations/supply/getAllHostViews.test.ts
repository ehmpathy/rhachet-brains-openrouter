import { asIsoTimeStamp } from 'iso-time';

import type { HostCallMark } from '../../domain.objects/HostCallMark';
import { getAllHostViews } from './getAllHostViews';
import { getOneHostView } from './getOneHostView';

const AS_OF = asIsoTimeStamp('2026-10-05T15:06:00.000Z');
const MARK_BAD: HostCallMark = {
  model: 'm',
  tag: 'a',
  at: asIsoTimeStamp('2026-10-05T15:05:00.000Z'),
  bad: true,
  speedTps: null,
};

describe('getAllHostViews', () => {
  const TEST_CASES: {
    description: string;
    given: Parameters<typeof getAllHostViews>[0];
    expect: { output: ReturnType<typeof getAllHostViews> };
  }[] = [
    {
      description: 'each tag reads the view of its own marks',
      given: { tags: ['a'], marksByTag: { a: [MARK_BAD] }, asOf: AS_OF },
      expect: {
        output: { a: getOneHostView({ marks: [MARK_BAD], asOf: AS_OF }) },
      },
    },
    {
      description: 'a tag with no marks reads an empty view',
      given: { tags: ['a', 'b'], marksByTag: { a: [MARK_BAD] }, asOf: AS_OF },
      expect: {
        output: {
          a: getOneHostView({ marks: [MARK_BAD], asOf: AS_OF }),
          b: getOneHostView({ marks: [], asOf: AS_OF }),
        },
      },
    },
    {
      description: 'no tags: no views',
      given: { tags: [], marksByTag: { a: [MARK_BAD] }, asOf: AS_OF },
      expect: { output: {} },
    },
  ];
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(getAllHostViews(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});

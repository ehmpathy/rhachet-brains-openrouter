import {
  addDuration,
  asIsoTimeStamp,
  type IsoTimeStamp,
  subDuration,
} from 'iso-time';
import { given, then, useThen, when } from 'test-fns';

import type { HostCallMark } from '../../domain.objects/HostCallMark';
import { getOneHostView } from './getOneHostView';

const AS_OF: IsoTimeStamp = asIsoTimeStamp('2026-12-25T12:00:00.000Z');

/**
 * .what = a mark made some minutes before the view's moment
 * .why = each case places marks by age, not by wall time
 */
const genMark = (input: {
  minutesAgo: number;
  bad: boolean;
  speedTps: number | null;
}): HostCallMark => ({
  model: 'deepseek/deepseek-v4.1-flash',
  tag: 'wafer',
  at: asIsoTimeStamp(subDuration(AS_OF, { minutes: input.minutesAgo })),
  bad: input.bad,
  speedTps: input.speedTps,
});

describe('getOneHostView', () => {
  given('[case1] no marks', () => {
    when('[t0] the view is read', () => {
      const view = useThen('it reads', async () =>
        getOneHostView({ marks: [], asOf: AS_OF }),
      );
      then('every count is zero and no speed is held', () => {
        expect(view).toEqual({
          badWithinWindow: 0,
          badDecayed: 0,
          goodDecayed: 0,
          speedsTps: [],
        });
      });
    });
  });

  given('[case2] two bad marks one minute apart', () => {
    when('[t0] the view is read', () => {
      const view = useThen('it reads', async () =>
        getOneHostView({
          marks: [
            genMark({ minutesAgo: 1, bad: true, speedTps: null }),
            genMark({ minutesAgo: 2, bad: true, speedTps: null }),
          ],
          asOf: AS_OF,
        }),
      );
      then('the window count is a plain 2, never a decayed sum', () => {
        expect(view.badWithinWindow).toEqual(2);
      });
      then('the decayed count sits under 2', () => {
        expect(view.badDecayed).toBeLessThan(2);
        expect(view.badDecayed).toBeGreaterThan(1.8);
      });
    });
  });

  given('[case3] a bad mark past the 15-min window', () => {
    when('[t0] the view is read', () => {
      const view = useThen('it reads', async () =>
        getOneHostView({
          marks: [genMark({ minutesAgo: 16, bad: true, speedTps: null })],
          asOf: AS_OF,
        }),
      );
      then('the window count omits it', () => {
        expect(view.badWithinWindow).toEqual(0);
      });
    });
  });

  given('[case4] marks at 0, 15, and 30 minutes of age', () => {
    when('[t0] the view is read', () => {
      const view = useThen('it reads', async () =>
        getOneHostView({
          marks: [
            genMark({ minutesAgo: 15, bad: true, speedTps: null }),
            genMark({ minutesAgo: 0, bad: false, speedTps: null }),
            genMark({ minutesAgo: 30, bad: false, speedTps: null }),
          ],
          asOf: AS_OF,
        }),
      );
      then('a bad mark 15 min old weighs one half', () => {
        expect(view.badDecayed).toBeCloseTo(0.5, 6);
      });
      then('good marks weigh 1 fresh plus one quarter at 30 min', () => {
        expect(view.goodDecayed).toBeCloseTo(1.25, 6);
      });
    });
  });

  given('[case5] served speeds of varied age, and some null', () => {
    when('[t0] the view is read', () => {
      const view = useThen('it reads', async () =>
        getOneHostView({
          marks: [
            genMark({ minutesAgo: 10, bad: false, speedTps: 60 }),
            genMark({ minutesAgo: 1, bad: false, speedTps: 90 }),
            genMark({ minutesAgo: 5, bad: true, speedTps: null }),
            genMark({ minutesAgo: 31, bad: false, speedTps: 200 }),
            genMark({ minutesAgo: 3, bad: false, speedTps: 70 }),
          ],
          asOf: AS_OF,
        }),
      );
      then('speeds are newest first, within 30 min, with no null', () => {
        expect(view.speedsTps).toEqual([90, 70, 60]);
      });
    });
  });

  given('[case6] more than 30 served speeds within the window', () => {
    when('[t0] the view is read', () => {
      const view = useThen('it reads', async () =>
        getOneHostView({
          marks: Array.from({ length: 35 }, (_, index) =>
            genMark({ minutesAgo: index * 0.5, bad: false, speedTps: index }),
          ),
          asOf: AS_OF,
        }),
      );
      then('only the newest 30 are kept', () => {
        expect(view.speedsTps).toEqual(Array.from({ length: 30 }, (_, i) => i));
      });
    });
  });

  given('[case7] a mark stamped after the view moment', () => {
    when('[t0] the view is read', () => {
      const view = useThen('it reads', async () =>
        getOneHostView({
          marks: [
            {
              ...genMark({ minutesAgo: 0, bad: true, speedTps: 40 }),
              at: asIsoTimeStamp(addDuration(AS_OF, { minutes: 1 })),
            },
          ],
          asOf: AS_OF,
        }),
      );
      then('it reads as a fresh mark', () => {
        expect(view).toEqual({
          badWithinWindow: 1,
          badDecayed: 1,
          goodDecayed: 0,
          speedsTps: [40],
        });
      });
    });
  });
});

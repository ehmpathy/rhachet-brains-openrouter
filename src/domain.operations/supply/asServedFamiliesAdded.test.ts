import { asIsoTimeStamp } from 'iso-time';
import { given, then, when } from 'test-fns';

import { asServedFamiliesAdded } from './asServedFamiliesAdded';

const AT = asIsoTimeStamp('2026-12-25T10:05:00.000Z');
const WINDOW = { minutes: 5 };

/**
 * .what = the families a served record holds, read back from its json
 * .why = each case asserts on the record the reduce wrote
 */
const asFamilies = (input: { written: string }): Record<string, string> =>
  (JSON.parse(input.written) as { families: Record<string, string> }).families; // .note = the reduce writes only this shape. removal: none — a test read of its own output

/**
 * .what = a family key of a fixed width, from an ordinal
 * .why = the cap case needs many distinct families
 */
const asFamily = (input: { at: number }) =>
  `fam_${input.at.toString(16).padStart(32, '0')}`;

describe('asServedFamiliesAdded', () => {
  given('[case1] an absent record', () => {
    when('[t0] one family is served', () => {
      then('the record holds that family at that serve', () => {
        expect(
          asFamilies({
            written: asServedFamiliesAdded({
              prior: undefined,
              family: asFamily({ at: 1 }),
              at: AT,
              window: WINDOW,
            }),
          }),
        ).toEqual({ [asFamily({ at: 1 })]: AT });
      });
    });
  });

  given(
    '[case2] a record with a serve inside and a serve outside the window',
    () => {
      const prior = JSON.stringify({
        families: {
          [asFamily({ at: 1 })]: '2026-12-25T10:01:00.000Z',
          [asFamily({ at: 2 })]: '2026-12-25T09:59:00.000Z',
        },
      });
      when('[t0] a third family is served', () => {
        const families = asFamilies({
          written: asServedFamiliesAdded({
            prior,
            family: asFamily({ at: 3 }),
            at: AT,
            window: WINDOW,
          }),
        });
        then('the old serve is pruned, the recent one kept', () => {
          expect(Object.keys(families).sort()).toEqual([
            asFamily({ at: 1 }),
            asFamily({ at: 3 }),
          ]);
        });
      });

      // .why = a fan sibling sent after the first serve must still read warm
      //        once a later sibling lands; a later serve must not overwrite it
      when('[t1] a family whose serve is live is served again', () => {
        const families = asFamilies({
          written: asServedFamiliesAdded({
            prior,
            family: asFamily({ at: 1 }),
            at: AT,
            window: WINDOW,
          }),
        });
        then('it keeps its earliest live serve', () => {
          expect(families[asFamily({ at: 1 })]).toEqual(
            '2026-12-25T10:01:00.000Z',
          );
        });
      });

      when('[t2] a family whose serve aged out is served again', () => {
        const families = asFamilies({
          written: asServedFamiliesAdded({
            prior,
            family: asFamily({ at: 2 }),
            at: AT,
            window: WINDOW,
          }),
        });
        then('its serve takes the new stamp', () => {
          expect(families[asFamily({ at: 2 })]).toEqual(AT);
        });
      });
    },
  );

  given('[case3] a record already at the cap', () => {
    const prior = JSON.stringify({
      families: Object.fromEntries(
        Array.from({ length: 64 }, (_, at) => [
          asFamily({ at }),
          asIsoTimeStamp(
            `2026-12-25T10:04:${String(at % 60).padStart(2, '0')}.${String(at).padStart(3, '0')}Z`,
          ),
        ]),
      ),
    });
    when('[t0] one more family is served', () => {
      const families = asFamilies({
        written: asServedFamiliesAdded({
          prior,
          family: asFamily({ at: 999 }),
          at: AT,
          window: WINDOW,
        }),
      });
      then('the record holds 64 families', () => {
        expect(Object.keys(families).length).toEqual(64);
      });
      then('the newest serve is kept', () => {
        expect(families[asFamily({ at: 999 })]).toEqual(AT);
      });
      then('the oldest serve is dropped', () => {
        expect(families[asFamily({ at: 0 })]).toBeUndefined();
      });
    });
  });

  given('[case4] a corrupt record', () => {
    when('[t0] one family is served', () => {
      then('the corrupt entry reads as empty, and the serve lands', () => {
        expect(
          asFamilies({
            written: asServedFamiliesAdded({
              prior: JSON.stringify({ families: { x: 'not-a-stamp' } }),
              family: asFamily({ at: 1 }),
              at: AT,
              window: WINDOW,
            }),
          }),
        ).toEqual({ [asFamily({ at: 1 })]: AT });
      });
    });
  });
});

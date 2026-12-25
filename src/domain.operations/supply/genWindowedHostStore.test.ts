import { asIsoTimeStamp } from 'iso-time';
import { given, then, useThen, when } from 'test-fns';

import { genWindowedHostStore } from './genWindowedHostStore';

type Item = { at: ReturnType<typeof asIsoTimeStamp>; value: number };

const asItem = (input: { at: string; value: number }): Item => ({
  at: asIsoTimeStamp(input.at),
  value: input.value,
});

describe('genWindowedHostStore', () => {
  given('[case1] a store with a 30-min window', () => {
    when('[t0] items are set across the window and read inside it', () => {
      const scene = useThen('it reads', async () => {
        const store = genWindowedHostStore<Item>({ window: { minutes: 30 } });
        store.set({
          model: 'm',
          tag: 'a',
          item: asItem({ at: '2026-12-25T11:00:00.000Z', value: 1 }),
        });
        store.set({
          model: 'm',
          tag: 'a',
          item: asItem({ at: '2026-12-25T11:40:00.000Z', value: 2 }),
        });
        store.set({
          model: 'm',
          tag: 'b',
          item: asItem({ at: '2026-12-25T11:45:00.000Z', value: 3 }),
        });
        return {
          read: store.getAll({
            model: 'm',
            tags: ['a', 'b', 'c'],
            asOf: asIsoTimeStamp('2026-12-25T11:50:00.000Z'),
          }),
        };
      });

      then('a write trims items past the window, per host', () => {
        expect(scene.read.a?.map((item) => item.value)).toEqual([2]);
      });

      then('each host reads its own series; an unseen host reads empty', () => {
        expect(scene.read.b?.map((item) => item.value)).toEqual([3]);
        expect(scene.read.c).toEqual([]);
      });
    });

    when('[t1] a read comes after a gap past the window', () => {
      const scene = useThen('it reads', async () => {
        const store = genWindowedHostStore<Item>({ window: { minutes: 30 } });
        store.set({
          model: 'm',
          tag: 'a',
          item: asItem({ at: '2026-12-25T11:00:00.000Z', value: 1 }),
        });
        return {
          read: store.getAll({
            model: 'm',
            tags: ['a'],
            asOf: asIsoTimeStamp('2026-12-25T11:31:00.000Z'),
          }),
        };
      });

      then(
        'the read ages each item as of its own moment, so the expired item is left out',
        () => {
          expect(scene.read.a).toEqual([]);
        },
      );
    });

    when('[t2] two stores exist', () => {
      const scene = useThen('it reads', async () => {
        const first = genWindowedHostStore<Item>({ window: { minutes: 30 } });
        const second = genWindowedHostStore<Item>({ window: { minutes: 30 } });
        first.set({
          model: 'm',
          tag: 'a',
          item: asItem({ at: '2026-12-25T11:00:00.000Z', value: 1 }),
        });
        second.del();
        return {
          read: first.getAll({
            model: 'm',
            tags: ['a'],
            asOf: asIsoTimeStamp('2026-12-25T11:05:00.000Z'),
          }),
        };
      });

      then('each holds its own map: a clear of one leaves the other', () => {
        expect(scene.read.a?.map((item) => item.value)).toEqual([1]);
      });
    });
  });
});

import { asSpeedFloorTps } from './asSpeedFloorTps';
import { asSupplyFilters } from './asSupplyFilters';

describe('asSpeedFloorTps', () => {
  test('reads the slowest speed word', () => {
    expect(
      asSpeedFloorTps({
        filters: asSupplyFilters({
          segment: 'speed=min50tps&speed.p90=min40tps',
        }),
      }),
    ).toEqual(40);
  });
  test('reads null where no speed word is written', () => {
    expect(
      asSpeedFloorTps({ filters: asSupplyFilters({ segment: 'floor' }) }),
    ).toEqual(null);
  });
});

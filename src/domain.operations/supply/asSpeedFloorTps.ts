import type { SupplyFilters } from './asSupplyFilters';

/**
 * .what = the speed floor the live crawl clock halves: the slowest speed word
 * .why = the crawl clock cancels under half the slug's slowest speed floor (F19);
 *        a slug with no speed word has no crawl clock
 */
export const asSpeedFloorTps = (input: {
  filters: SupplyFilters;
}): number | null => {
  const floors = [
    input.filters.speedMinTps,
    ...Object.values(input.filters.speedTailMinTps),
  ].filter((tps): tps is number => tps !== null);
  return floors.length ? Math.min(...floors) : null;
};

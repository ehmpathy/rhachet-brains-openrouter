import type { IsoDuration } from 'iso-time';
import {
  isSimpleCacheConditionError,
  type SimpleOnDiskCache,
} from 'simple-on-disk-cache';

import { CacheRecordsContendedError } from '../../domain.objects/CacheRecordsContendedError';

/**
 * .what = one try at the reduce: read the entry and its version, then write the reduced value only if the version still holds
 * .why = replies on one host land at once. a plain read, reduce, write would
 *        let two writers both read one value and one of them be lost
 *
 * .note = returns the written value, or null where another writer landed first
 */
const setCacheRecordReducedOnce = async (
  input: {
    key: string;
    reduce: (prior: string | undefined) => string;
    expiration: IsoDuration;
  },
  context: { cache: Pick<SimpleOnDiskCache, 'version' | 'get' | 'set'> },
): Promise<string | null> => {
  // read the entry and its version from the source, never a memory copy
  const version = await context.cache.version(input.key);
  const prior =
    version === undefined
      ? undefined
      : await context.cache
          .get(input.key, { condition: { version } })
          .catch((error) => {
            if (!isSimpleCacheConditionError(error)) throw error;
            return null; // .note = the entry moved since its version was read: a lost race
          });
  if (prior === null) return null;
  const next = input.reduce(prior);

  // write only if no other writer landed between the read and the write
  return context.cache
    .set(input.key, next, {
      expiration: input.expiration,
      condition: { version: version ?? null },
    })
    .then(() => next)
    .catch((error) => {
      if (!isSimpleCacheConditionError(error)) throw error;
      return null; // .note = another writer landed first: a lost race
    });
};

/**
 * .what = reduces one record entry, as a compare-and-set, and returns the value written
 * .why = each concurrent writer lands; none is written over by another. the
 *        compare-and-set reads the physical entry, so it holds across processes
 *        that share the disk as well as within one
 *
 * .note = each round of a contended reduce has one winner, so N concurrent
 *         writers need at most N tries. past `triesMax` the disk is stuck, not
 *         contended, and the reduce throws `CacheRecordsContendedError`
 * .note = `reduce` must be pure: a lost race calls it again on the newer value
 */
export const setCacheRecordReduced = async (
  input: {
    key: string;
    reduce: (prior: string | undefined) => string;
    expiration: IsoDuration;
    triesMax: number;
  },
  context: { cache: Pick<SimpleOnDiskCache, 'version' | 'get' | 'set'> },
): Promise<string> => {
  // one try; a win returns the value it wrote
  const written = await setCacheRecordReducedOnce(input, context);
  if (written !== null) return written;

  // a lost race tries again, up to the bound
  if (input.triesMax <= 1)
    throw new CacheRecordsContendedError(
      'a cache-read record lost every compare-and-set race; the record was not written',
      { key: input.key },
    );
  return setCacheRecordReduced(
    { ...input, triesMax: input.triesMax - 1 },
    context,
  );
};

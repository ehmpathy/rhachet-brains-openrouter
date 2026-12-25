import { CacheRecordsContendedError } from '../../domain.objects/CacheRecordsContendedError';

/**
 * .what = the disk faults a cache-read record may meet: no write permission, no space, a read-only disk, a busy file, an i/o fault, no file handles, a dir deleted under it
 * .why = each names the machine's disk, never the reply; a reply already served
 *        must not be lost to one
 */
const DISK_FAULT_CODES = [
  'EACCES',
  'EPERM',
  'EROFS',
  'ENOSPC',
  'EDQUOT',
  'EBUSY',
  'EIO',
  'EMFILE',
  'ENFILE',
  'ENOENT',
];

/**
 * .what = is this error a fault of the cache-read records, which a served reply may outlive
 * .why = the one allowlist the observer catches; every other error rethrows
 *        (`rule.forbid.failhide`)
 */
export const isCacheRecordFault = (input: { error: unknown }): boolean => {
  if (input.error instanceof CacheRecordsContendedError) return true;
  if (!(input.error instanceof Error)) return false;
  // node's fs errors carry `code`, which the Error type does not declare
  const code = 'code' in input.error ? input.error.code : undefined;
  return typeof code === 'string' && DISK_FAULT_CODES.includes(code);
};

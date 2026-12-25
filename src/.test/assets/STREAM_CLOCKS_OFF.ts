import type { asStreamClocks } from '../../domain.operations/supply/asStreamClocks';

/**
 * .what = the live guard's clocks with no latent and no crawl clock
 * .why = a case about how the walk reads a host's answer is held to the bound
 *        and the stall clock alone; the clocks have their own cases
 */
export const STREAM_CLOCKS_OFF: ReturnType<typeof asStreamClocks> = {
  latentMs: null,
  crawlFloorTps: null,
  crawlProbeMs: 2_000,
  crawlMarkTokens: 300,
  stallMs: 15_000,
};

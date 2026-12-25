import type { StreamProgress } from './getOneStreamClockVerdict';

/**
 * .what = how many characters make one token, on average
 * .why = the clocks count output by characters; a chunk is no token (R3)
 */
const CHARS_PER_TOKEN = 4;

/**
 * .what = the stream's progress after one chunk with output lands
 * .why = the clocks read the first token, the last chunk, and the output so far;
 *        the widest gap between chunks feeds the observed record
 *
 * .note = the first chunk with output sets the first token; a gap is measured
 *         only between two chunks with output
 */
export const asStreamProgressNext = (input: {
  progress: StreamProgress;
  outputChars: number; // the output characters before this chunk
  widestGapMs: number; // the widest gap before this chunk
  chunkAtMs: number;
  chars: number; // this chunk's output characters
}): { progress: StreamProgress; outputChars: number; widestGapMs: number } => {
  const { progress } = input;

  // the gap since the prior chunk, if one landed
  const gapMs =
    progress.lastChunkMs === null ? 0 : input.chunkAtMs - progress.lastChunkMs;

  // the output so far, and the clocks' read of it
  const outputChars = input.outputChars + input.chars;
  return {
    progress: {
      firstTokenMs: progress.firstTokenMs ?? input.chunkAtMs,
      lastChunkMs: input.chunkAtMs,
      outputTokensEst: outputChars / CHARS_PER_TOKEN,
    },
    outputChars,
    widestGapMs: Math.max(input.widestGapMs, gapMs),
  };
};

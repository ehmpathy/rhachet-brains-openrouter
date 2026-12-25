/**
 * .what = a promise that resolves after a wait, with a clear that cancels its timer
 * .why = the stream races its next read against the next clock deadline; each
 *        deadline is cleared once the race settles, so no timer outlives the hop
 *
 * .note = a negative wait resolves at once
 */
export const asDeadline = (input: {
  waitMs: number;
}): { promise: Promise<'deadline'>; clear: () => void } => {
  // .note = deliberate mutation: `ref` holds the timer the executor sets, so `clear` can reach it; local here
  const ref: { timer: ReturnType<typeof setTimeout> | null } = { timer: null };
  const promise = new Promise<'deadline'>((resolve) => {
    ref.timer = setTimeout(
      () => resolve('deadline'),
      Math.max(0, input.waitMs),
    );
  });
  return {
    promise,
    clear: () => {
      if (ref.timer) clearTimeout(ref.timer);
    },
  };
};

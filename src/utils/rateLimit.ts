/**
 * Minimal serialized rate limiter.
 *
 * The Analytics Export API allows max 2 requests/second per key. We serialize
 * calls through a promise chain and ensure a minimum spacing between them so a
 * burst of tool calls doesn't trip the limit.
 */

let lastRun = 0;
let chain: Promise<void> = Promise.resolve();

/** Resolve once it is safe to make the next call, spacing calls by `minIntervalMs`. */
export function throttle(minIntervalMs: number): Promise<void> {
  chain = chain.then(async () => {
    const wait = lastRun + minIntervalMs - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRun = Date.now();
  });
  return chain;
}

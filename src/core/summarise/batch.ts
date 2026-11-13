/** Posts summarised per batch; the rest wait for the next daily run (`posts_deferred=`). */
export const POST_BATCH_CAP = 15;

/** How many waiting posts a batch leaves for the next run. */
export function postsDeferred(waiting: number): number {
  return waiting - Math.min(waiting, POST_BATCH_CAP);
}

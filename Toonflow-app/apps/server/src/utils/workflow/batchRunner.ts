export async function runBatch<T>(items: T[], concurrency: number, run: (item: T) => Promise<void>, onSettled?: (item: T, error?: unknown) => Promise<void> | void) {
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const item = items[cursor++]!;
      let failure: unknown;
      try { await run(item); } catch (error) { failure = error; }
      await onSettled?.(item, failure);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, worker));
}

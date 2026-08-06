/** 長文の engine 計算を UI スレッドから切り離すための Worker factory。 */
export function createEngineWorker(): Worker {
  return new Worker(
    new URL("./engine.worker.ts", import.meta.url),
    { type: "module" },
  );
}

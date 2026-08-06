import { useEffect } from "react";
import { createEngineWorker } from "../workers/createEngineWorker.js";

/** T5 の足場: 画面実装は T6 以降で追加する。 */
export function App(): null {
  useEffect(() => {
    const worker = createEngineWorker();

    return () => worker.terminate();
  }, []);

  return null;
}

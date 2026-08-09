import type { Chunk, TerrainPoint, UserProfile } from "@crest/engine";
import type { ReaderChunk } from "../reader/loop.js";
import type { FrequencyExport } from "../frequency/table.js";
import type { PrepareRequest, PreparedFailure, PreparedResponse } from "./engine.worker.js";

/**
 * postMessage/onmessage を Promise にくるむための最小インターフェース。
 * 実体は DOM の Worker がそのまま満たすが、テストでは差し替えられる。
 */
export interface MessagePort {
  postMessage(message: unknown): void;
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  addEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
  removeEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  removeEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
}

export interface PreparedSession {
  readerChunks: ReaderChunk[];
  chunks: Chunk[];
  terrain: TerrainPoint[];
  frequency: FrequencyExport;
}

export function requestPreparedChunks(
  port: MessagePort,
  request: {
    text: string;
    lang: "ja" | "en";
    profile: UserProfile;
    frequency?: FrequencyExport;
  },
): Promise<PreparedSession> {
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<PreparedResponse | PreparedFailure>): void => {
      cleanup();
      const data = event.data;
      if (data.type === "prepare-failed") {
        reject(new Error(data.message));
        return;
      }
      const { readerChunks, chunks, terrain, frequency } = data;
      resolve({ readerChunks, chunks, terrain, frequency });
    };
    const onError = (event: ErrorEvent): void => {
      cleanup();
      reject(new Error(event.message || "engine worker failed"));
    };
    const cleanup = (): void => {
      port.removeEventListener("message", onMessage);
      port.removeEventListener("error", onError);
    };

    port.addEventListener("message", onMessage);
    port.addEventListener("error", onError);

    const message: PrepareRequest = { type: "prepare", ...request };
    port.postMessage(message);
  });
}

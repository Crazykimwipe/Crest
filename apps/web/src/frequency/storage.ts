import { importFrequencyTable } from "./table.js";
import type { FrequencyExport } from "./table.js";

export const FREQUENCY_STORAGE_KEY = "crest:frequency";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** 壊れた保存値なら未定義を返し、seed のみで動かす。 */
export function loadFrequency(storage: StorageLike): FrequencyExport | undefined {
  const raw = storage.getItem(FREQUENCY_STORAGE_KEY);
  if (raw === null) return undefined;
  try {
    return importFrequencyTable(raw);
  } catch {
    return undefined;
  }
}

export function saveFrequency(storage: StorageLike, value: FrequencyExport): void {
  try {
    storage.setItem(FREQUENCY_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // 容量超過でも読書体験は壊さない。
  }
}

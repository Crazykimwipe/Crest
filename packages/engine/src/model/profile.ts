import type {
  Chunk,
  ChunkFeatures,
  ChunkStat,
  FeatureWeights,
  ReadEvent,
  TerrainPoint,
  UserProfile,
} from "../types.js";

/** EWMA の平滑化係数 */
export const EWMA_ALPHA = 0.3;
/** automatized 昇格に必要な最低遭遇回数 */
export const PROMOTE_MIN_N = 5;
/** 直近この回数ノーブレーキなら昇格候補 */
export const PROMOTE_CLEAN_RUN = 5;
/** ブレーキの責任配分。現在チャンクから遡って掛ける重み (§4.1) */
export const BLAME_DECAY: readonly number[] = [1.0, 0.5, 0.25];
/** 忘却の半減期 (ms)。14日 */
export const FORGET_HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000;

const SGD_LEARNING_RATE = 0.05;
const FEATURE_NAMES = ["lexical", "syntactic", "surprisal", "information", "discourse"] as const;

/** 個人モデル参照用の正規化キー。小文字化し、数字列を # に潰す。 */
export function chunkKey(text: string): string {
  return text.toLowerCase().replace(/[0-9０-９]+/g, "#").replace(/\s+/g, " ").trim();
}

function sigmoid(value: number): number {
  if (value >= 0) {
    const exp = Math.exp(-value);
    return 1 / (1 + exp);
  }

  const exp = Math.exp(value);
  return exp / (1 + exp);
}

function initialStat(key: string, plannedMs: number, at: number): ChunkStat {
  return {
    key,
    ewmaTime: plannedMs,
    n: 0,
    lastBrakeAt: -1,
    lastSeenAt: at,
    state: "new",
  };
}

function demote(state: ChunkStat["state"]): ChunkStat["state"] {
  if (state === "automatized") return "stable";
  if (state === "stable") return "seen";
  return state;
}

function ewmaBounded(previous: number, plannedMs: number, braked: boolean): number {
  const candidate = previous + EWMA_ALPHA * (plannedMs - previous);

  // plannedMs は観測した必要時間そのものではない。ノーブレーキは上界、ブレーキは
  // 下界なので、同じ対称平均へ入れると速く見せたこと自体を「簡単だった」と誤学習し、
  // 速度上昇を自己強化してしまう。最小の打ち切り更新として、上界では下げる方向、
  // 下界では上げる方向にだけ EWMA を動かす。
  return braked ? Math.max(previous, candidate) : Math.min(previous, candidate);
}

function isAlignedChunk(
  chunkIndex: number,
  chunks: readonly Chunk[],
  terrain: readonly TerrainPoint[],
): boolean {
  return Number.isInteger(chunkIndex) &&
    chunkIndex >= 0 &&
    chunks[chunkIndex] !== undefined &&
    terrain[chunkIndex]?.chunkIndex === chunkIndex;
}

function collectShownEvents(
  events: readonly ReadEvent[],
  chunks: readonly Chunk[],
  terrain: readonly TerrainPoint[],
): Extract<ReadEvent, { type: "chunk_shown" }>[] {
  const shown: Extract<ReadEvent, { type: "chunk_shown" }>[] = [];

  for (const event of events) {
    if (event.type !== "chunk_shown" || !isAlignedChunk(event.chunkIndex, chunks, terrain)) {
      continue;
    }

    if (!Number.isFinite(event.plannedMs) || event.plannedMs <= 0) {
      continue;
    }
    shown.push(event);
  }

  return shown;
}

function brakeIndices(events: readonly ReadEvent[]): ReadonlySet<number> {
  const indices = new Set<number>();

  for (const event of events) {
    if (event.type === "brake") {
      indices.add(event.chunkIndex);
    }
  }

  return indices;
}

function promoteIfEligible(stat: ChunkStat, t0: number, braked: boolean): ChunkStat["state"] {
  const cleanRun = stat.lastBrakeAt === -1 || stat.n - stat.lastBrakeAt >= PROMOTE_CLEAN_RUN;

  if (!braked && stat.n >= PROMOTE_MIN_N && cleanRun && stat.ewmaTime < t0 * 0.7) {
    return "automatized";
  }

  return stat.state;
}

function applySgd(
  weights: FeatureWeights,
  features: ChunkFeatures,
  predictedBrake: number,
  label: 0 | 1,
  sampleWeight: number,
): void {
  const gradient = SGD_LEARNING_RATE * sampleWeight * (label - predictedBrake);

  for (const name of FEATURE_NAMES) {
    weights[name] += gradient * features[name];
  }
}

/**
 * イベントログと、そのセッションで使用した chunks / terrain から個人モデルを更新する。
 * chunks と terrain は chunkIndex で整列済みであることを前提とし、不整合なイベントは無視する。
 */
export function updateProfile(
  profile: UserProfile,
  events: readonly ReadEvent[],
  chunks: readonly Chunk[],
  terrain: readonly TerrainPoint[],
): UserProfile {
  const stats: Record<string, ChunkStat> = { ...profile.stats };
  const weights: FeatureWeights = { ...profile.weights };
  const shown = collectShownEvents(events, chunks, terrain);
  const directBrakes = brakeIndices(events);

  for (const observation of shown) {
    const chunk = chunks[observation.chunkIndex];
    const point = terrain[observation.chunkIndex];
    if (chunk === undefined || point === undefined) {
      continue;
    }
    const previous = stats[chunk.key] ?? initialStat(
      chunk.key,
      observation.plannedMs,
      observation.t,
    );
    const braked = directBrakes.has(observation.chunkIndex);
    const n = previous.n + 1;
    const updated: ChunkStat = {
      ...previous,
      ewmaTime: ewmaBounded(previous.ewmaTime, observation.plannedMs, braked),
      n,
      lastBrakeAt: braked ? n : previous.lastBrakeAt,
      lastSeenAt: observation.t,
      state: braked ? demote(previous.state) : previous.state,
    };

    updated.state = promoteIfEligible(updated, point.t0, braked);
    stats[chunk.key] = updated;
  }

  const shownByIndex = new Map<number, Extract<ReadEvent, { type: "chunk_shown" }>>();
  for (const observation of shown) {
    shownByIndex.set(observation.chunkIndex, observation);
  }

  const blameByIndex = new Map<number, number>();
  for (const event of events) {
    if (event.type !== "brake") {
      continue;
    }

    for (let offset = 0; offset < BLAME_DECAY.length; offset += 1) {
      const index = event.chunkIndex - offset;
      const credit = BLAME_DECAY[offset];
      if (credit !== undefined && shownByIndex.has(index)) {
        blameByIndex.set(index, (blameByIndex.get(index) ?? 0) + credit);
      }
    }
  }

  for (const observation of shown) {
    const chunk = chunks[observation.chunkIndex];
    const point = terrain[observation.chunkIndex];
    if (chunk === undefined || point === undefined) {
      continue;
    }
    const stat = stats[chunk.key];
    if (stat === undefined) {
      continue;
    }

    const probability = sigmoid(observation.speed * stat.ewmaTime / observation.plannedMs - 1);
    const blame = blameByIndex.get(observation.chunkIndex);
    applySgd(weights, point.features, probability, blame === undefined ? 0 : 1, blame ?? 1);
  }

  return { ...profile, weights, stats };
}

/** 未遭遇期間による信頼度の減衰。1.0 = 新鮮、0 に近づくほど忘却。 */
export function retention(stat: ChunkStat, now: number): number {
  const dt = Math.max(0, now - stat.lastSeenAt);
  return Math.pow(0.5, dt / FORGET_HALF_LIFE_MS);
}

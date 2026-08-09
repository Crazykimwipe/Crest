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
export const FEATURE_WEIGHT_MIN = 0;
export const FEATURE_WEIGHT_MAX = 4;

export function clampFeatureWeight(value: number): number {
  return Math.min(FEATURE_WEIGHT_MAX, Math.max(FEATURE_WEIGHT_MIN, value));
}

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

function demote(state: ChunkStat["state"], times: number): ChunkStat["state"] {
  let next = state;

  for (let step = 0; step < times; step += 1) {
    if (next === "automatized") next = "stable";
    else if (next === "stable") next = "seen";
  }

  return next;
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

function buildTimeline(
  events: readonly ReadEvent[],
  chunks: readonly Chunk[],
  terrain: readonly TerrainPoint[],
): {
  timeline: { seq: number; chunkIndex: number; plannedMs: number; t: number }[];
  shownEvents: Extract<ReadEvent, { type: "chunk_shown" }>[];
  brakesBySeq: ReadonlyMap<number, number>;
} {
  const timeline: { seq: number; chunkIndex: number; plannedMs: number; t: number }[] = [];
  const shownEvents: Extract<ReadEvent, { type: "chunk_shown" }>[] = [];
  const brakesBySeq = new Map<number, number>();

  for (const event of events) {
    if (event.type === "chunk_shown") {
      if (!isAlignedChunk(event.chunkIndex, chunks, terrain) ||
        !Number.isFinite(event.plannedMs) || event.plannedMs <= 0) {
        continue;
      }

      const seq = timeline.length;
      timeline.push({ seq, chunkIndex: event.chunkIndex, plannedMs: event.plannedMs, t: event.t });
      shownEvents.push(event);
      continue;
    }

    if (event.type !== "brake") {
      continue;
    }

    for (let index = timeline.length - 1; index >= 0; index -= 1) {
      const shown = timeline[index];
      if (shown !== undefined && shown.t <= event.t) {
        brakesBySeq.set(shown.seq, (brakesBySeq.get(shown.seq) ?? 0) + 1);
        break;
      }
    }
  }

  return { timeline, shownEvents, brakesBySeq };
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
    weights[name] = clampFeatureWeight(weights[name] + gradient * features[name]);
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
  const { timeline, shownEvents, brakesBySeq } = buildTimeline(events, chunks, terrain);
  const predictionEwmaBySeq = new Map<number, number>();

  for (const shown of timeline) {
    const chunk = chunks[shown.chunkIndex];
    const point = terrain[shown.chunkIndex];
    if (chunk === undefined || point === undefined) {
      continue;
    }
    const previous = stats[chunk.key] ?? initialStat(
      chunk.key,
      shown.plannedMs,
      shown.t,
    );
    const brakeCount = brakesBySeq.get(shown.seq) ?? 0;
    const braked = brakeCount > 0;
    const n = previous.n + 1;
    predictionEwmaBySeq.set(shown.seq, previous.ewmaTime);
    const updated: ChunkStat = {
      ...previous,
      ewmaTime: ewmaBounded(previous.ewmaTime, shown.plannedMs, braked),
      n,
      lastBrakeAt: braked ? n : previous.lastBrakeAt,
      lastSeenAt: shown.t,
      state: braked ? demote(previous.state, 1) : previous.state,
    };

    updated.state = promoteIfEligible(updated, point.t0, braked);
    stats[chunk.key] = updated;
  }

  const blameBySeq = new Map<number, number>();
  for (const [brakeSeq, brakeCount] of brakesBySeq) {
    for (let offset = 0; offset < BLAME_DECAY.length; offset += 1) {
      const seq = brakeSeq - offset;
      const credit = BLAME_DECAY[offset];
      if (credit !== undefined && seq >= 0) {
        blameBySeq.set(seq, (blameBySeq.get(seq) ?? 0) + credit * brakeCount);
      }
    }
  }

  for (const shown of timeline) {
    const chunk = chunks[shown.chunkIndex];
    const point = terrain[shown.chunkIndex];
    const event = shownEvents[shown.seq];
    const predictionEwma = predictionEwmaBySeq.get(shown.seq);
    if (chunk === undefined || point === undefined || event === undefined || predictionEwma === undefined) {
      continue;
    }

    const probability = sigmoid(event.speed * predictionEwma / shown.plannedMs - 1);
    const blame = blameBySeq.get(shown.seq);
    applySgd(weights, point.features, probability, blame === undefined ? 0 : 1, blame ?? 1);
  }

  return { ...profile, weights, stats };
}

/** 未遭遇期間による信頼度の減衰。1.0 = 新鮮、0 に近づくほど忘却。 */
export function retention(stat: ChunkStat, now: number): number {
  const dt = Math.max(0, now - stat.lastSeenAt);
  return Math.pow(0.5, dt / FORGET_HALF_LIFE_MS);
}

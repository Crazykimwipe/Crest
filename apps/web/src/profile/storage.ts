import { clampFeatureWeight } from "@crest/engine";
import type { UserProfile } from "@crest/engine";
import { createDefaultProfile } from "./defaultProfile.js";
import { DEFAULT_BASE_SPEED } from "./cruise.js";

export const PROFILE_STORAGE_KEY = "crest:profile";

export function profileStorageKey(lang: "ja" | "en"): string {
  return `${PROFILE_STORAGE_KEY}:v3:${lang}`;
}

function previousProfileStorageKey(lang: "ja" | "en"): string {
  return `${PROFILE_STORAGE_KEY}:v2:${lang}`;
}

/**
 * stats はチャンクキーごとに増え続けるため、localStorage を圧迫しないよう上限を設ける。
 * 超えた場合は最終遭遇が古いものから捨てる(忘却は retention() が別途担うが、
 * ここでは純粋に容量のための足切り)。
 */
const MAX_STORED_CHUNK_STATS = 5000;
const PREVIOUS_JAPANESE_DEFAULT_BASE_SPEED = 480;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseProfile(raw: string, fallback: UserProfile): UserProfile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainObject(parsed)) return null;

  const { baseSpeed, targetChunkLen, weights, stats } = parsed;
  if (typeof baseSpeed !== "number" || !Number.isFinite(baseSpeed) || baseSpeed <= 0) return null;
  if (typeof targetChunkLen !== "number" || !Number.isFinite(targetChunkLen)) return null;
  if (!isPlainObject(weights) || !isPlainObject(stats)) return null;

  // キャストせず、既知のキーごとに検証しながら組み立てる。
  const restoredWeights = { ...fallback.weights };
  for (const key of Object.keys(fallback.weights) as (keyof UserProfile["weights"])[]) {
    const value = weights[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    restoredWeights[key] = clampFeatureWeight(value);
  }

  const restoredStats: UserProfile["stats"] = {};
  for (const [key, value] of Object.entries(stats)) {
    if (!isPlainObject(value)) continue;
    const { ewmaTime, n, lastBrakeAt, lastSeenAt, state } = value;
    if (typeof ewmaTime !== "number" || !Number.isFinite(ewmaTime)) continue;
    if (typeof n !== "number" || !Number.isFinite(n)) continue;
    if (typeof lastBrakeAt !== "number" || typeof lastSeenAt !== "number") continue;
    if (state !== "new" && state !== "seen" && state !== "stable" && state !== "automatized") continue;
    restoredStats[key] = { key, ewmaTime, n, lastBrakeAt, lastSeenAt, state };
  }

  return {
    baseSpeed,
    targetChunkLen,
    weights: restoredWeights,
    stats: restoredStats,
  };
}

/**
 * 旧v2の未調整な日本語既定値だけを新しいコールドスタートへ一度だけ移す。
 * ブレーキ履歴があれば480は学習結果とみなし、速度も含めてそのまま保持する。
 */
function migratePreviousProfile(
  profile: UserProfile,
  lang: "ja" | "en",
  fallback: UserProfile,
): UserProfile {
  const hasBrakeHistory = Object.values(profile.stats).some((stat) => stat.lastBrakeAt >= 0);
  return lang === "ja" &&
      profile.baseSpeed === PREVIOUS_JAPANESE_DEFAULT_BASE_SPEED &&
      !hasBrakeHistory
    ? { ...profile, baseSpeed: fallback.baseSpeed }
    : profile;
}

/** 壊れた保存値でアプリが起動不能にならないよう、検証に失敗したら既定値へ落とす。 */
export function loadProfile(storage: StorageLike, lang: "ja" | "en"): UserProfile {
  const fallback = createDefaultProfile(lang);
  const current = storage.getItem(profileStorageKey(lang));
  if (current !== null) {
    return parseProfile(current, fallback) ?? fallback;
  }

  const previous = storage.getItem(previousProfileStorageKey(lang));
  if (previous !== null) {
    const restored = parseProfile(previous, fallback);
    if (restored === null) return fallback;
    const migrated = migratePreviousProfile(restored, lang, fallback);
    saveProfile(storage, lang, migrated);
    return migrated;
  }

  // v1は日英で同じキーを使っていた。目標長が言語既定値と一致する場合だけ安全に引き継ぐ。
  const legacy = storage.getItem(PROFILE_STORAGE_KEY);
  if (legacy === null) return fallback;
  const restored = parseProfile(legacy, fallback);
  if (restored?.targetChunkLen !== fallback.targetChunkLen) return fallback;
  return restored.baseSpeed === DEFAULT_BASE_SPEED && fallback.baseSpeed !== DEFAULT_BASE_SPEED
    ? { ...restored, baseSpeed: fallback.baseSpeed }
    : restored;
}

export function saveProfile(
  storage: StorageLike,
  lang: "ja" | "en",
  profile: UserProfile,
): void {
  const entries = Object.entries(profile.stats);
  const kept = entries.length <= MAX_STORED_CHUNK_STATS
    ? entries
    : [...entries]
        .sort(([, a], [, b]) => b.lastSeenAt - a.lastSeenAt)
        .slice(0, MAX_STORED_CHUNK_STATS);

  const payload: UserProfile = {
    baseSpeed: profile.baseSpeed,
    targetChunkLen: profile.targetChunkLen,
    weights: profile.weights,
    stats: Object.fromEntries(kept),
  };

  try {
    storage.setItem(profileStorageKey(lang), JSON.stringify(payload));
  } catch {
    // 容量超過などで保存できなくても読書体験は壊さない。次回は既定値から始まる。
  }
}

/** automatized 段階に達したチャンクの数。成長の指標として画面に出す。 */
export function countAutomatized(profile: UserProfile): number {
  return Object.values(profile.stats).filter((stat) => stat.state === "automatized").length;
}

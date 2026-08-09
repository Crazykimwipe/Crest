import type { ReadEvent, TerrainPoint } from "../types.js";

/** 重み付き階段法のパラメータ (design-spec §4.2)。 */
export const STAIRCASE = {
  fastAccelIntervalMs: 2500,
  fastAccelStep: 1.04,
  accelIntervalMs: 8000,
  accelStep: 1.02,
  explicitAccelStep: 1.12,
  brakeStep: 0.88,
  holdStep: 0.82,
  warmupChunks: 3,
  minMult: 0.5,
  maxMult: 3.0,
} as const;

export interface SchedulerState {
  mult: number;
  index: number;
  lastAccelAt: number;
  warmupLeft: number;
}

export interface Scheduler {
  readonly state: Readonly<SchedulerState>;
  durationFor(index: number, now: number): number;
  brake(now: number): void;
  holdStart(now: number): void;
  holdEnd(now: number): void;
  tick(now: number): void;
  drainEvents(): ReadEvent[];
}

function clampMult(mult: number): number {
  return Math.min(STAIRCASE.maxMult, Math.max(STAIRCASE.minMult, mult));
}

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be finite`);
  }
}

export function createScheduler(terrain: readonly TerrainPoint[], startMult: number): Scheduler {
  assertFinite(startMult, "startMult");

  let state: SchedulerState = {
    mult: clampMult(startMult * 0.9),
    index: 0,
    lastAccelAt: 0,
    warmupLeft: 0,
  };
  let holding = false;
  let hasBraked = false;
  let events: ReadEvent[] = [];

  const updateState = (next: Partial<SchedulerState>): void => {
    state = { ...state, ...next };
  };

  const emit = (event: ReadEvent): void => {
    events.push(event);
  };

  const durationFor = (index: number, now: number): number => {
    assertFinite(now, "now");
    if (!Number.isInteger(index) || index < 0 || index >= terrain.length) {
      throw new RangeError(`chunk index out of range: ${index}`);
    }

    const point = terrain[index];
    if (point === undefined) {
      throw new RangeError(`chunk index out of range: ${index}`);
    }
    assertFinite(point.t0, `terrain[${index}].t0`);
    if (point.t0 < 0) {
      throw new RangeError(`terrain[${index}].t0 must be non-negative`);
    }

    const plannedMs = point.t0 / state.mult;
    const isWarmingUp = state.warmupLeft > 0;
    updateState({
      index,
      warmupLeft: isWarmingUp ? state.warmupLeft - 1 : 0,
      lastAccelAt: isWarmingUp ? now : state.lastAccelAt,
    });
    emit({ t: now, type: "chunk_shown", chunkIndex: index, plannedMs, speed: state.mult });
    return plannedMs;
  };

  const brake = (now: number): void => {
    assertFinite(now, "now");
    hasBraked = true;
    const mult = clampMult(state.mult * STAIRCASE.brakeStep);
    updateState({ mult, lastAccelAt: now });
    emit({ t: now, type: "brake", chunkIndex: state.index, speed: mult });
  };

  const holdStart = (now: number): void => {
    assertFinite(now, "now");
    if (holding) return;
    holding = true;
    updateState({ lastAccelAt: now });
    emit({ t: now, type: "hold_start", chunkIndex: state.index });
  };

  const holdEnd = (now: number): void => {
    assertFinite(now, "now");
    if (!holding) return;
    holding = false;
    updateState({
      mult: clampMult(state.mult * STAIRCASE.holdStep),
      lastAccelAt: now,
      warmupLeft: STAIRCASE.warmupChunks,
    });
    emit({ t: now, type: "hold_end", chunkIndex: state.index });
  };

  const tick = (now: number): void => {
    assertFinite(now, "now");
    if (holding || state.warmupLeft > 0 || state.mult >= STAIRCASE.maxMult) return;

    const accelIntervalMs = hasBraked
      ? STAIRCASE.accelIntervalMs
      : STAIRCASE.fastAccelIntervalMs;
    const accelStep = hasBraked ? STAIRCASE.accelStep : STAIRCASE.fastAccelStep;
    const elapsed = now - state.lastAccelAt;
    if (elapsed < accelIntervalMs) return;

    const steps = Math.floor(elapsed / accelIntervalMs);
    for (let step = 0; step < steps && state.mult < STAIRCASE.maxMult; step += 1) {
      const t = state.lastAccelAt + accelIntervalMs;
      const mult = clampMult(state.mult * accelStep);
      updateState({ mult, lastAccelAt: t });
      emit({ t, type: "accel_step", speed: mult });
    }
  };

  const drainEvents = (): ReadEvent[] => {
    const drained = events;
    events = [];
    return drained;
  };

  return {
    get state(): Readonly<SchedulerState> {
      return state;
    },
    durationFor,
    brake,
    holdStart,
    holdEnd,
    tick,
    drainEvents,
  };
}

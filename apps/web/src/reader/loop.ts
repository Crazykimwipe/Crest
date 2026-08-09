import { STAIRCASE } from "@crest/engine";
import type { ReadEvent } from "@crest/engine";

export type ReaderState = "idle" | "calibrating" | "cruise" | "braked" | "held" | "finished";

export interface ReaderChunk {
  text: string;
  plannedMs: number;
  /** Explicit clause boundary used for hold-release rewind. */
  startsClause?: boolean;
}

export interface ReaderRenderer {
  initialize(chunks: readonly ReaderChunk[], lang: "en" | "ja", reducedMotion: boolean): void;
  render(index: number, progress: number, state: ReaderState, speed: number): void;
  destroy(): void;
}

export type ReaderFrameCallback = (now: number) => void;

export interface ReaderFrameDriver {
  request(callback: ReaderFrameCallback): number;
  cancel(handle: number): void;
}

export interface ReaderLoopOptions {
  textId: string;
  lang: "en" | "ja";
  chunks: readonly ReaderChunk[];
  startSpeed: number;
  calibrationChunks?: number;
  reducedMotion: boolean;
  /** 読み切った/中断した瞬間に一度だけ呼ばれる。学習と結果表示のフック。 */
  onFinish?: (events: readonly ReadEvent[]) => void;
}

export interface ReaderLoop {
  readonly state: ReaderState;
  readonly index: number;
  readonly speed: number;
  readonly events: readonly ReadEvent[];
  start(now: number): void;
  brake(now: number): void;
  hold(now: number): void;
  resume(now: number): void;
  accelerate(now: number): void;
  swipeAccelerate(now: number): void;
  finish(now: number): void;
  destroy(): void;
}

const INITIAL_SPEED_FACTOR = 0.9;

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be finite`);
  }
}

function clampSpeed(speed: number): number {
  return Math.min(STAIRCASE.maxMult, Math.max(STAIRCASE.minMult, speed));
}

export function createReaderLoop(
  options: ReaderLoopOptions,
  renderer: ReaderRenderer,
  frames: ReaderFrameDriver,
): ReaderLoop {
  assertFinite(options.startSpeed, "startSpeed");
  if (options.startSpeed <= 0) {
    throw new RangeError("startSpeed must be positive");
  }

  for (let index = 0; index < options.chunks.length; index += 1) {
    const chunk = options.chunks[index];
    if (chunk === undefined || !Number.isFinite(chunk.plannedMs) || chunk.plannedMs <= 0) {
      throw new RangeError(`chunks[${index}].plannedMs must be positive and finite`);
    }
  }

  const calibrationChunks = Math.max(1, Math.trunc(options.calibrationChunks ?? STAIRCASE.warmupChunks));
  const events: ReadEvent[] = [];
  let state: ReaderState = "idle";
  let index = 0;
  let speed = clampSpeed(options.startSpeed * INITIAL_SPEED_FACTOR);
  let shownCount = 0;
  let shownAt = 0;
  let deadline = 0;
  let lastAccelAt = 0;
  let holdBaselineSpeed: number | null = null;
  let hasBraked = false;
  let brakeHadOccurredBefore = false;
  let provisionalBrakeEventIndex: number | null = null;
  let warmupLeft = 0;
  let frameHandle: number | null = null;
  let destroyed = false;

  renderer.initialize(options.chunks, options.lang, options.reducedMotion);

  const scheduleFrame = (): void => {
    if (frameHandle === null && state !== "idle" && state !== "held" && state !== "finished") {
      frameHandle = frames.request(onFrame);
    }
  };

  const cancelFrame = (): void => {
    if (frameHandle !== null) {
      frames.cancel(frameHandle);
      frameHandle = null;
    }
  };

  const durationFor = (chunkIndex: number): number => {
    const chunk = options.chunks[chunkIndex];
    if (chunk === undefined) return 0;
    return chunk.plannedMs / speed;
  };

  const showChunk = (chunkIndex: number, now: number): void => {
    index = chunkIndex;
    shownAt = now;
    const plannedMs = durationFor(index);
    deadline = now + plannedMs;
    if (state === "calibrating") {
      shownCount += 1;
      if (shownCount >= calibrationChunks) state = "cruise";
    } else if (state === "braked") {
      state = "cruise";
      holdBaselineSpeed = null;
      provisionalBrakeEventIndex = null;
    }
    if (warmupLeft > 0) {
      warmupLeft -= 1;
      lastAccelAt = now;
    }
    events.push({ t: now, type: "chunk_shown", chunkIndex: index, plannedMs, speed });
    renderer.render(index, 0, state, speed);
  };

  const complete = (now: number): void => {
    if (state === "finished") return;
    cancelFrame();
    state = "finished";
    events.push({ t: now, type: "session_end", chunkIndex: index });
    renderer.render(index, 1, state, speed);
    options.onFinish?.(events);
  };

  const runAutomaticAcceleration = (now: number): void => {
    if (state !== "cruise" || warmupLeft > 0) return;
    const accelIntervalMs = hasBraked
      ? STAIRCASE.accelIntervalMs
      : STAIRCASE.fastAccelIntervalMs;
    const accelStep = hasBraked ? STAIRCASE.accelStep : STAIRCASE.fastAccelStep;
    while (now - lastAccelAt >= accelIntervalMs && speed < STAIRCASE.maxMult) {
      lastAccelAt += accelIntervalMs;
      speed = clampSpeed(speed * accelStep);
      deadline = shownAt + durationFor(index);
      events.push({ t: lastAccelAt, type: "accel_step", speed });
    }
  };

  function onFrame(now: number): void {
    frameHandle = null;
    if (destroyed || state === "idle" || state === "held" || state === "finished") return;
    assertFinite(now, "frame time");

    runAutomaticAcceleration(now);
    if (now >= deadline) {
      if (index + 1 >= options.chunks.length) {
        complete(now);
        return;
      }
      showChunk(index + 1, now);
    } else {
      const duration = deadline - shownAt;
      const progress = duration > 0 ? Math.min(1, Math.max(0, (now - shownAt) / duration)) : 1;
      renderer.render(index, progress, state, speed);
    }
    scheduleFrame();
  }

  const rewindToClauseStart = (): number => {
    let clauseIndex = index;
    while (clauseIndex > 0 && options.chunks[clauseIndex]?.startsClause !== true) {
      clauseIndex -= 1;
    }
    return clauseIndex;
  };

  return {
    get state(): ReaderState {
      return state;
    },
    get index(): number {
      return index;
    },
    get speed(): number {
      return speed;
    },
    get events(): readonly ReadEvent[] {
      return events;
    },
    start(now: number): void {
      assertFinite(now, "now");
      if (destroyed || state !== "idle") return;
      events.push({ t: now, type: "session_start", textId: options.textId, speed });
      lastAccelAt = now;
      if (options.chunks.length === 0) {
        complete(now);
        return;
      }
      state = "calibrating";
      showChunk(0, now);
      scheduleFrame();
    },
    brake(now: number): void {
      assertFinite(now, "now");
      if (destroyed || state === "idle" || state === "held" || state === "finished") return;
      holdBaselineSpeed = speed;
      brakeHadOccurredBefore = hasBraked;
      hasBraked = true;
      speed = clampSpeed(speed * STAIRCASE.brakeStep);
      lastAccelAt = now;
      deadline = shownAt + durationFor(index);
      state = "braked";
      provisionalBrakeEventIndex = events.length;
      events.push({ t: now, type: "brake", chunkIndex: index, speed });
      renderer.render(index, 0, state, speed);
    },
    hold(now: number): void {
      assertFinite(now, "now");
      if (destroyed || state === "idle" || state === "held" || state === "finished") return;
      holdBaselineSpeed ??= speed;
      provisionalBrakeEventIndex = null;
      cancelFrame();
      state = "held";
      lastAccelAt = now;
      events.push({ t: now, type: "hold_start", chunkIndex: index });
      renderer.render(index, 0, state, speed);
    },
    resume(now: number): void {
      assertFinite(now, "now");
      if (destroyed || state !== "held") return;
      events.push({ t: now, type: "hold_end", chunkIndex: index });
      speed = clampSpeed((holdBaselineSpeed ?? speed) * STAIRCASE.holdStep);
      holdBaselineSpeed = null;
      provisionalBrakeEventIndex = null;
      warmupLeft = STAIRCASE.warmupChunks;
      lastAccelAt = now;
      state = "cruise";
      showChunk(rewindToClauseStart(), now);
      scheduleFrame();
    },
    accelerate(now: number): void {
      assertFinite(now, "now");
      if (destroyed || state === "idle" || state === "held" || state === "finished") return;
      holdBaselineSpeed = null;
      provisionalBrakeEventIndex = null;
      speed = clampSpeed(speed * STAIRCASE.explicitAccelStep);
      lastAccelAt = now;
      deadline = shownAt + durationFor(index);
      if (state === "braked") state = "cruise";
      events.push({ t: now, type: "accel_step", speed });
      renderer.render(index, 0, state, speed);
    },
    swipeAccelerate(now: number): void {
      assertFinite(now, "now");
      if (
        destroyed
        || state !== "braked"
        || holdBaselineSpeed === null
        || provisionalBrakeEventIndex === null
      ) return;

      speed = clampSpeed(holdBaselineSpeed * STAIRCASE.explicitAccelStep);
      holdBaselineSpeed = null;
      hasBraked = brakeHadOccurredBefore;
      events.splice(provisionalBrakeEventIndex, 1);
      provisionalBrakeEventIndex = null;
      lastAccelAt = now;
      deadline = shownAt + durationFor(index);
      state = "cruise";
      events.push({ t: now, type: "accel_step", speed });
      renderer.render(index, 0, state, speed);
    },
    finish(now: number): void {
      assertFinite(now, "now");
      if (destroyed || state === "idle") return;
      complete(now);
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      cancelFrame();
      renderer.destroy();
    },
  };
}

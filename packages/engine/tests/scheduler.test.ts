import { describe, expect, it, vi } from "vitest";
import { createScheduler, STAIRCASE } from "../src/scheduler/scheduler.js";
import type { TerrainPoint } from "../src/types.js";

const f = { lexical: 0, syntactic: 0, surprisal: 0, information: 0, discourse: 0 };
const terrain: readonly TerrainPoint[] = [
  { chunkIndex: 0, t0: 900, features: f, hasUnknownWord: false },
  { chunkIndex: 1, t0: 1350, features: f, hasUnknownWord: true },
  { chunkIndex: 2, t0: 720, features: f, hasUnknownWord: false },
];

describe("createScheduler", () => {
  it("starts at 90% of the previous cruise multiplier", () => {
    expect(createScheduler(terrain, 2).state.mult).toBeCloseTo(1.8);
  });

  it("uses the fast staircase before the first brake", () => {
    expect(STAIRCASE.fastAccelIntervalMs).toBe(2500);
    const s = createScheduler(terrain, 1);
    const initial = s.state.mult;
    s.tick(STAIRCASE.fastAccelIntervalMs - 1);
    expect(s.state.mult).toBeCloseTo(initial);
    s.tick(STAIRCASE.fastAccelIntervalMs);
    expect(s.state.mult).toBeCloseTo(initial * STAIRCASE.fastAccelStep);
    expect(s.state.lastAccelAt).toBe(STAIRCASE.fastAccelIntervalMs);
  });

  it("applies every elapsed acceleration step", () => {
    const s = createScheduler(terrain, 1);
    const initial = s.state.mult;
    s.tick(STAIRCASE.fastAccelIntervalMs * 3);
    expect(s.state.mult).toBeCloseTo(initial * STAIRCASE.fastAccelStep ** 3);
    expect(s.state.lastAccelAt).toBe(STAIRCASE.fastAccelIntervalMs * 3);
    expect(s.drainEvents()).toHaveLength(3);
  });

  it("permanently switches to the normal staircase after the first brake", () => {
    const s = createScheduler(terrain, 1);
    s.durationFor(1, 100);
    s.drainEvents();
    const before = s.state.mult;
    s.brake(1000);
    expect(s.state.mult).toBeCloseTo(before * STAIRCASE.brakeStep);
    expect(s.state.lastAccelAt).toBe(1000);
    expect(s.drainEvents()).toEqual([
      { t: 1000, type: "brake", chunkIndex: 1, speed: s.state.mult },
    ]);
    const braked = s.state.mult;
    s.tick(1000 + STAIRCASE.fastAccelIntervalMs);
    expect(s.state.mult).toBeCloseTo(braked);
    s.tick(1000 + STAIRCASE.accelIntervalMs - 1);
    expect(s.state.mult).toBeCloseTo(braked);
    s.tick(1000 + STAIRCASE.accelIntervalMs);
    expect(s.state.mult).toBeCloseTo(braked * STAIRCASE.accelStep);
  });

  it("applies every elapsed normal step after a brake", () => {
    const s = createScheduler(terrain, 1);
    s.brake(0);
    s.drainEvents();
    const braked = s.state.mult;

    s.tick(STAIRCASE.accelIntervalMs * 3);

    expect(s.state.mult).toBeCloseTo(braked * STAIRCASE.accelStep ** 3);
    expect(s.state.lastAccelAt).toBe(STAIRCASE.accelIntervalMs * 3);
    expect(s.drainEvents()).toHaveLength(3);
  });

  it("clamps mult between minMult and maxMult", () => {
    const slow = createScheduler(terrain, 0.01);
    expect(slow.state.mult).toBe(STAIRCASE.minMult);
    for (let i = 0; i < 20; i += 1) slow.brake(i);
    expect(slow.state.mult).toBe(STAIRCASE.minMult);

    const fast = createScheduler(terrain, 100);
    expect(fast.state.mult).toBe(STAIRCASE.maxMult);
    fast.tick(STAIRCASE.fastAccelIntervalMs * 10);
    expect(fast.state.mult).toBe(STAIRCASE.maxMult);
    expect(fast.drainEvents()).toEqual([]);
  });

  it("applies warmup after hold release", () => {
    const s = createScheduler(terrain, 1);
    const before = s.state.mult;
    s.holdStart(1000);
    s.holdEnd(2000);
    expect(s.state.mult).toBeCloseTo(before * STAIRCASE.holdStep);
    expect(s.state.warmupLeft).toBe(STAIRCASE.warmupChunks);
    s.tick(10000);
    expect(s.state.mult).toBeCloseTo(before * STAIRCASE.holdStep);
    s.durationFor(0, 10100);
    s.durationFor(1, 10200);
    s.durationFor(2, 10300);
    expect(s.state.warmupLeft).toBe(0);
    expect(s.state.lastAccelAt).toBe(10300);
    const warm = s.state.mult;
    s.tick(10300 + STAIRCASE.fastAccelIntervalMs - 1);
    expect(s.state.mult).toBeCloseTo(warm);
    s.tick(10300 + STAIRCASE.fastAccelIntervalMs);
    expect(s.state.mult).toBeCloseTo(warm * STAIRCASE.fastAccelStep);
  });

  it("does not accelerate while a hold is active", () => {
    const s = createScheduler(terrain, 1);
    const before = s.state.mult;
    s.holdStart(500);
    s.tick(500 + STAIRCASE.fastAccelIntervalMs * 4);
    expect(s.state.mult).toBeCloseTo(before);
  });

  it("emits a ReadEvent for every state change", () => {
    const s = createScheduler(terrain, 1);
    const shownMs = s.durationFor(1, 100);
    s.brake(200);
    s.holdStart(300);
    s.holdEnd(400);
    s.durationFor(0, 500);
    s.durationFor(1, 600);
    s.durationFor(2, 700);
    s.tick(700 + STAIRCASE.accelIntervalMs);
    const events = s.drainEvents();
    expect(events.map((e) => e.type)).toEqual([
      "chunk_shown", "brake", "hold_start", "hold_end",
      "chunk_shown", "chunk_shown", "chunk_shown", "accel_step",
    ]);
    expect(events[0]).toEqual({ t: 100, type: "chunk_shown", chunkIndex: 1, plannedMs: shownMs, speed: 0.9 });
    expect(events[events.length - 1]).toEqual({
      t: 700 + STAIRCASE.accelIntervalMs, type: "accel_step", speed: s.state.mult,
    });
    expect(s.drainEvents()).toEqual([]);
  });

  it("uses terrain time divided by the current multiplier", () => {
    const s = createScheduler(terrain, 2);
    const plannedMs = s.durationFor(1, 10);
    expect(plannedMs).toBeCloseTo(terrain[1]!.t0 / s.state.mult);
    expect(s.state.index).toBe(1);
  });

  it("rejects an invalid chunk index without emitting an event", () => {
    const s = createScheduler(terrain, 1);
    const before = s.state;
    expect(() => s.durationFor(-1, 0)).toThrow(RangeError);
    expect(() => s.durationFor(terrain.length, 0)).toThrow(RangeError);
    expect(s.state).toEqual(before);
    expect(s.drainEvents()).toEqual([]);
  });

  it("never calls Date.now internally", () => {
    const s = createScheduler(terrain, 1);
    const spy = vi.spyOn(Date, "now").mockImplementation(() => {
      throw new Error("Date.now must not be called");
    });
    try {
      s.durationFor(0, 0);
      s.brake(1);
      s.holdStart(2);
      s.holdEnd(3);
      s.tick(3 + STAIRCASE.accelIntervalMs);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});

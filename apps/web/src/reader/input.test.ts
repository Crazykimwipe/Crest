import { describe, expect, it } from "vitest";
import { bindReaderInput } from "./input.js";

interface ScheduledTimer {
  callback: () => void;
  dueAt: number;
  active: boolean;
}

class ManualTiming {
  current = 0;
  timers: ScheduledTimer[] = [];
  vibrations: number[] = [];

  now = (): number => this.current;

  setTimer = (callback: () => void, delay: number): ScheduledTimer => {
    const timer = { callback, dueAt: this.current + delay, active: true };
    this.timers.push(timer);
    return timer;
  };

  clearTimer = (timer: unknown): void => {
    (timer as ScheduledTimer).active = false;
  };

  vibrate = (duration: number): void => {
    this.vibrations.push(duration);
  };

  advance(ms: number): void {
    this.current += ms;
    for (const timer of this.timers) {
      if (timer.active && timer.dueAt <= this.current) {
        timer.active = false;
        timer.callback();
      }
    }
  }
}

class InteractiveEventTarget extends EventTarget {
  closest(selector: string): InteractiveEventTarget | null {
    return selector.includes("button") ? this : null;
  }
}

function keyboardEvent(type: "keydown" | "keyup", key: string, repeat = false): Event {
  const event = new Event(type, { cancelable: true });
  Object.defineProperties(event, {
    key: { value: key },
    repeat: { value: repeat },
  });
  return event;
}

function pointerEvent(type: string, clientX: number, clientY: number): Event {
  const event = new Event(type, { cancelable: true });
  Object.defineProperties(event, {
    clientX: { value: clientX },
    clientY: { value: clientY },
  });
  return event;
}

describe("bindReaderInput", () => {
  it("brakes on pointerdown, holds at 350 ms, and resumes on release", () => {
    const target = new EventTarget();
    const timing = new ManualTiming();
    const calls: string[] = [];
    const binding = bindReaderInput(target, {
      brake: (now) => calls.push(`brake:${now}`),
      hold: (now) => calls.push(`hold:${now}`),
      resume: (now) => calls.push(`resume:${now}`),
      accelerate: (now) => calls.push(`accelerate:${now}`),
      swipeAccelerate: (now) => calls.push(`swipeAccelerate:${now}`),
    }, timing);

    target.dispatchEvent(new Event("pointerdown"));
    expect(calls).toEqual(["brake:0"]);
    expect(timing.vibrations).toEqual([8]);

    timing.advance(349);
    expect(calls).toEqual(["brake:0"]);
    timing.advance(1);
    expect(calls).toEqual(["brake:0", "hold:350"]);

    target.dispatchEvent(new Event("pointerup"));
    expect(calls).toEqual(["brake:0", "hold:350", "resume:350"]);
    binding.destroy();
  });

  it("maps Space to brake/hold and ArrowUp to explicit acceleration", () => {
    const target = new EventTarget();
    const timing = new ManualTiming();
    const calls: string[] = [];
    const binding = bindReaderInput(target, {
      brake: () => calls.push("brake"),
      hold: () => calls.push("hold"),
      resume: () => calls.push("resume"),
      accelerate: () => calls.push("accelerate"),
      swipeAccelerate: () => calls.push("swipeAccelerate"),
    }, timing);

    target.dispatchEvent(keyboardEvent("keydown", " "));
    target.dispatchEvent(keyboardEvent("keydown", " ", true));
    expect(calls).toEqual(["brake"]);
    timing.advance(350);
    target.dispatchEvent(keyboardEvent("keyup", " "));
    target.dispatchEvent(keyboardEvent("keydown", "ArrowUp"));

    expect(calls).toEqual(["brake", "hold", "resume", "accelerate"]);
    binding.destroy();
  });

  it("leaves pointer, Space, and ArrowUp events to an interactive control", () => {
    const target = new InteractiveEventTarget();
    const timing = new ManualTiming();
    const calls: string[] = [];
    const binding = bindReaderInput(target, {
      brake: () => calls.push("brake"),
      hold: () => calls.push("hold"),
      resume: () => calls.push("resume"),
      accelerate: () => calls.push("accelerate"),
      swipeAccelerate: () => calls.push("swipeAccelerate"),
    }, timing);
    const spaceDown = keyboardEvent("keydown", " ");
    const spaceUp = keyboardEvent("keyup", " ");
    const arrowUp = keyboardEvent("keydown", "ArrowUp");

    target.dispatchEvent(new Event("pointerdown"));
    target.dispatchEvent(new Event("pointerup"));
    target.dispatchEvent(spaceDown);
    timing.advance(350);
    target.dispatchEvent(spaceUp);
    target.dispatchEvent(arrowUp);

    expect(calls).toEqual([]);
    expect(spaceDown.defaultPrevented).toBe(false);
    expect(spaceUp.defaultPrevented).toBe(false);
    expect(arrowUp.defaultPrevented).toBe(false);
    expect(timing.vibrations).toEqual([]);
    binding.destroy();
  });

  it("cancels a short press without entering hold", () => {
    const target = new EventTarget();
    const timing = new ManualTiming();
    const calls: string[] = [];
    const binding = bindReaderInput(target, {
      brake: () => calls.push("brake"),
      hold: () => calls.push("hold"),
      resume: () => calls.push("resume"),
      accelerate: () => calls.push("accelerate"),
      swipeAccelerate: () => calls.push("swipeAccelerate"),
    }, timing);

    target.dispatchEvent(new Event("pointerdown"));
    timing.advance(100);
    target.dispatchEvent(new Event("pointerup"));
    timing.advance(350);

    expect(calls).toEqual(["brake"]);
    binding.destroy();
  });

  it("classifies a vertically dominant 48 px upward move as acceleration", () => {
    const target = new EventTarget();
    const timing = new ManualTiming();
    const calls: string[] = [];
    const binding = bindReaderInput(target, {
      brake: () => calls.push("brake"),
      hold: () => calls.push("hold"),
      resume: () => calls.push("resume"),
      accelerate: () => calls.push("accelerate"),
      swipeAccelerate: () => calls.push("swipeAccelerate"),
    }, timing);

    target.dispatchEvent(pointerEvent("pointerdown", 120, 300));
    timing.advance(100);
    const move = pointerEvent("pointermove", 125, 252);
    target.dispatchEvent(move);
    timing.advance(350);
    target.dispatchEvent(pointerEvent("pointerup", 125, 252));

    expect(calls).toEqual(["brake", "swipeAccelerate"]);
    expect(move.defaultPrevented).toBe(true);
    binding.destroy();
  });

  it.each([
    ["a 47 px move", 120, 253],
    ["a horizontal move", 190, 240],
    ["a downward move", 120, 360],
  ])("keeps %s as a brake gesture", (_label, clientX, clientY) => {
    const target = new EventTarget();
    const timing = new ManualTiming();
    const calls: string[] = [];
    const binding = bindReaderInput(target, {
      brake: () => calls.push("brake"),
      hold: () => calls.push("hold"),
      resume: () => calls.push("resume"),
      accelerate: () => calls.push("accelerate"),
      swipeAccelerate: () => calls.push("swipeAccelerate"),
    }, timing);

    target.dispatchEvent(pointerEvent("pointerdown", 120, 300));
    target.dispatchEvent(pointerEvent("pointermove", clientX, clientY));
    target.dispatchEvent(pointerEvent("pointerup", clientX, clientY));

    expect(calls).toEqual(["brake"]);
    binding.destroy();
  });
});

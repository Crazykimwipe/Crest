import { describe, expect, it, vi } from "vitest";
import {
  bindReaderChromeActivity,
  CHROME_VISIBLE_MS,
  INITIAL_CHROME_VISIBLE_MS,
  createReaderChromeController,
} from "./readerChrome.js";

interface Timer {
  callback: () => void;
  delay: number;
  active: boolean;
}

describe("createReaderChromeController", () => {
  it("keeps the first guide visible for six seconds, then uses a shorter reveal interval", () => {
    const visibility: boolean[] = [];
    const timers: Timer[] = [];
    const controller = createReaderChromeController({
      setVisible: (visible) => visibility.push(visible),
      schedule: (callback, delay) => {
        const timer = { callback, delay, active: true };
        timers.push(timer);
        return timer;
      },
      cancel: (timer) => { (timer as Timer).active = false; },
    });

    controller.start();
    expect(visibility).toEqual([true]);
    expect(timers[0]?.delay).toBe(INITIAL_CHROME_VISIBLE_MS);
    controller.reveal();
    expect(visibility).toEqual([true, true]);
    expect(timers).toHaveLength(1);
    timers[0]?.callback();
    expect(visibility).toEqual([true, true, false]);

    controller.reveal();
    expect(visibility).toEqual([true, true, false, true]);
    expect(timers[1]?.delay).toBe(CHROME_VISIBLE_MS);
  });

  it("cancels the pending hide when destroyed", () => {
    const timers: Timer[] = [];
    const controller = createReaderChromeController({
      setVisible: () => undefined,
      schedule: (callback, delay) => {
        const timer = { callback, delay, active: true };
        timers.push(timer);
        return timer;
      },
      cancel: (timer) => { (timer as Timer).active = false; },
    });

    controller.start();
    controller.destroy();

    expect(timers[0]?.active).toBe(false);
  });

  it("keeps controls visible while focus is inside the reader chrome", () => {
    const visibility: boolean[] = [];
    const timers: Timer[] = [];
    let canHide = false;
    const controller = createReaderChromeController({
      setVisible: (visible) => visibility.push(visible),
      schedule: (callback, delay) => {
        const timer = { callback, delay, active: true };
        timers.push(timer);
        return timer;
      },
      cancel: (timer) => { (timer as Timer).active = false; },
      canHide: () => canHide,
    });

    controller.start();
    timers[0]?.callback();
    expect(visibility).toEqual([true]);
    expect(timers).toHaveLength(2);

    canHide = true;
    timers[1]?.callback();
    expect(visibility).toEqual([true, false]);
  });

  it("reveals on pointer, keyboard, and focus activity and removes the listeners", () => {
    const target = new EventTarget();
    const reveal = vi.fn();
    const binding = bindReaderChromeActivity(target, { reveal });

    target.dispatchEvent(new Event("pointerdown"));
    target.dispatchEvent(new Event("keydown"));
    target.dispatchEvent(new Event("focusin"));
    expect(reveal).toHaveBeenCalledTimes(3);

    binding.destroy();
    target.dispatchEvent(new Event("pointerdown"));
    target.dispatchEvent(new Event("keydown"));
    target.dispatchEvent(new Event("focusin"));
    expect(reveal).toHaveBeenCalledTimes(3);
  });
});

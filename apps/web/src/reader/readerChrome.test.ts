import { describe, expect, it } from "vitest";
import { CHROME_VISIBLE_MS, createReaderChromeController } from "./readerChrome.js";

interface Timer {
  callback: () => void;
  delay: number;
  active: boolean;
}

describe("createReaderChromeController", () => {
  it("hides after two seconds and a screen interaction reveals it for another interval", () => {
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
    expect(timers[0]?.delay).toBe(CHROME_VISIBLE_MS);
    timers[0]?.callback();
    expect(visibility).toEqual([true, false]);

    controller.reveal();
    expect(visibility).toEqual([true, false, true]);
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
});

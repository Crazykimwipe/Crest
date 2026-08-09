export const INITIAL_CHROME_VISIBLE_MS = 6_000;
export const CHROME_VISIBLE_MS = 2_500;

export interface ReaderChromeDependencies {
  setVisible(visible: boolean): void;
  schedule(callback: () => void, delayMs: number): unknown;
  cancel(handle: unknown): void;
  canHide?(): boolean;
}

export interface ReaderChromeController {
  start(): void;
  reveal(): void;
  destroy(): void;
}

export interface ReaderChromeActivityBinding {
  destroy(): void;
}

/** Pointer と keyboard のどちらで読んでも、操作クロームを同じように呼び戻す。 */
export function bindReaderChromeActivity(
  target: EventTarget,
  controller: Pick<ReaderChromeController, "reveal">,
): ReaderChromeActivityBinding {
  const reveal = (): void => controller.reveal();
  target.addEventListener("pointerdown", reveal);
  target.addEventListener("keydown", reveal);
  target.addEventListener("focusin", reveal);

  return {
    destroy(): void {
      target.removeEventListener("pointerdown", reveal);
      target.removeEventListener("keydown", reveal);
      target.removeEventListener("focusin", reveal);
    },
  };
}

export function createReaderChromeController(
  dependencies: ReaderChromeDependencies,
): ReaderChromeController {
  let hideTimer: unknown = null;
  let initialGuidePending = false;

  const scheduleHide = (delayMs: number, isInitialGuide = false): void => {
    if (hideTimer !== null) dependencies.cancel(hideTimer);
    hideTimer = dependencies.schedule(() => {
      hideTimer = null;
      if (isInitialGuide) initialGuidePending = false;
      if (dependencies.canHide?.() === false) {
        scheduleHide(CHROME_VISIBLE_MS);
        return;
      }
      dependencies.setVisible(false);
    }, delayMs);
  };

  const reveal = (): void => {
    dependencies.setVisible(true);
    if (initialGuidePending) return;
    scheduleHide(CHROME_VISIBLE_MS);
  };

  return {
    start(): void {
      initialGuidePending = true;
      dependencies.setVisible(true);
      scheduleHide(INITIAL_CHROME_VISIBLE_MS, true);
    },
    reveal,
    destroy(): void {
      if (hideTimer !== null) dependencies.cancel(hideTimer);
      hideTimer = null;
      initialGuidePending = false;
    },
  };
}

export const CHROME_VISIBLE_MS = 2_000;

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

  const scheduleHide = (): void => {
    if (hideTimer !== null) dependencies.cancel(hideTimer);
    hideTimer = dependencies.schedule(() => {
      hideTimer = null;
      if (dependencies.canHide?.() === false) {
        scheduleHide();
        return;
      }
      dependencies.setVisible(false);
    }, CHROME_VISIBLE_MS);
  };

  const reveal = (): void => {
    dependencies.setVisible(true);
    scheduleHide();
  };

  return {
    start: reveal,
    reveal,
    destroy(): void {
      if (hideTimer !== null) dependencies.cancel(hideTimer);
      hideTimer = null;
    },
  };
}

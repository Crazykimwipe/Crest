export const CHROME_VISIBLE_MS = 2_000;

export interface ReaderChromeDependencies {
  setVisible(visible: boolean): void;
  schedule(callback: () => void, delayMs: number): unknown;
  cancel(handle: unknown): void;
}

export interface ReaderChromeController {
  start(): void;
  reveal(): void;
  destroy(): void;
}

export function createReaderChromeController(
  dependencies: ReaderChromeDependencies,
): ReaderChromeController {
  let hideTimer: unknown = null;

  const scheduleHide = (): void => {
    if (hideTimer !== null) dependencies.cancel(hideTimer);
    hideTimer = dependencies.schedule(() => {
      hideTimer = null;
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

export interface ReaderInputActions {
  brake(now: number): void;
  hold(now: number): void;
  resume(now: number): void;
  accelerate(now: number): void;
}

export interface ReaderInputTiming {
  now(): number;
  setTimer(callback: () => void, delayMs: number): unknown;
  clearTimer(handle: unknown): void;
  vibrate?(durationMs: number): void;
}

export interface ReaderInputBinding {
  destroy(): void;
}

const HOLD_DELAY_MS = 350;

export function bindReaderInput(
  target: EventTarget,
  actions: ReaderInputActions,
  timing: ReaderInputTiming,
): ReaderInputBinding {
  let timer: unknown = null;
  let pressing = false;
  let held = false;

  const beginPress = (): void => {
    if (pressing) return;
    pressing = true;
    held = false;
    actions.brake(timing.now());
    timing.vibrate?.(8);
    timer = timing.setTimer(() => {
      timer = null;
      if (!pressing) return;
      held = true;
      actions.hold(timing.now());
    }, HOLD_DELAY_MS);
  };

  const endPress = (): void => {
    if (!pressing) return;
    pressing = false;
    if (timer !== null) {
      timing.clearTimer(timer);
      timer = null;
    }
    if (held) {
      held = false;
      actions.resume(timing.now());
    }
  };

  const onPointerDown: EventListener = () => beginPress();
  const onPointerEnd: EventListener = () => endPress();
  const onKeyDown: EventListener = (event) => {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.key === " ") {
      keyboardEvent.preventDefault();
      if (!keyboardEvent.repeat) beginPress();
      return;
    }
    if (keyboardEvent.key === "ArrowUp") {
      keyboardEvent.preventDefault();
      if (!keyboardEvent.repeat) actions.accelerate(timing.now());
    }
  };
  const onKeyUp: EventListener = (event) => {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.key !== " ") return;
    keyboardEvent.preventDefault();
    endPress();
  };

  target.addEventListener("pointerdown", onPointerDown);
  target.addEventListener("pointerup", onPointerEnd);
  target.addEventListener("pointercancel", onPointerEnd);
  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);

  return {
    destroy(): void {
      if (timer !== null) timing.clearTimer(timer);
      timer = null;
      pressing = false;
      held = false;
      target.removeEventListener("pointerdown", onPointerDown);
      target.removeEventListener("pointerup", onPointerEnd);
      target.removeEventListener("pointercancel", onPointerEnd);
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
    },
  };
}

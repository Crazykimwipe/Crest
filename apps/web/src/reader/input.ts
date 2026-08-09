export interface ReaderInputActions {
  brake(now: number): void;
  hold(now: number): void;
  resume(now: number): void;
  accelerate(now: number): void;
  swipeAccelerate(now: number): void;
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
const SWIPE_ACCEL_DISTANCE_PX = 48;
const SWIPE_VERTICAL_DOMINANCE = 1.25;
const INTERACTIVE_CONTROL_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  '[contenteditable="true"]',
  '[role="button"]',
].join(",");

function targetsInteractiveControl(event: Event): boolean {
  const target = event.target as { closest?: (selector: string) => unknown } | null;
  return typeof target?.closest === "function"
    && target.closest(INTERACTIVE_CONTROL_SELECTOR) !== null;
}

export function bindReaderInput(
  target: EventTarget,
  actions: ReaderInputActions,
  timing: ReaderInputTiming,
): ReaderInputBinding {
  let timer: unknown = null;
  let pressing = false;
  let held = false;
  let pointerStartX: number | null = null;
  let pointerStartY: number | null = null;

  const beginPress = (clientX: number | null = null, clientY: number | null = null): void => {
    if (pressing) return;
    pressing = true;
    held = false;
    pointerStartX = clientX;
    pointerStartY = clientY;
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
    pointerStartX = null;
    pointerStartY = null;
  };

  const onPointerDown: EventListener = (event) => {
    if (targetsInteractiveControl(event)) return;
    const pointerEvent = event as PointerEvent;
    const clientX = Number.isFinite(pointerEvent.clientX) ? pointerEvent.clientX : null;
    const clientY = Number.isFinite(pointerEvent.clientY) ? pointerEvent.clientY : null;
    beginPress(clientX, clientY);
  };
  const onPointerMove: EventListener = (event) => {
    if (!pressing || held || pointerStartX === null || pointerStartY === null) return;
    const pointerEvent = event as PointerEvent;
    const deltaX = pointerEvent.clientX - pointerStartX;
    const upwardDistance = pointerStartY - pointerEvent.clientY;
    if (
      upwardDistance < SWIPE_ACCEL_DISTANCE_PX
      || upwardDistance < Math.abs(deltaX) * SWIPE_VERTICAL_DOMINANCE
    ) return;

    pointerEvent.preventDefault();
    pressing = false;
    if (timer !== null) timing.clearTimer(timer);
    timer = null;
    pointerStartX = null;
    pointerStartY = null;
    actions.swipeAccelerate(timing.now());
  };
  const onPointerEnd: EventListener = () => endPress();
  const onKeyDown: EventListener = (event) => {
    if (targetsInteractiveControl(event)) return;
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
    if (targetsInteractiveControl(event)) return;
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.key !== " ") return;
    keyboardEvent.preventDefault();
    endPress();
  };

  target.addEventListener("pointerdown", onPointerDown);
  target.addEventListener("pointermove", onPointerMove);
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
      pointerStartX = null;
      pointerStartY = null;
      target.removeEventListener("pointerdown", onPointerDown);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerup", onPointerEnd);
      target.removeEventListener("pointercancel", onPointerEnd);
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
    },
  };
}

interface ViewportStyle {
  setProperty(name: string, value: string): void;
  removeProperty(name: string): void;
}

interface ViewportRoot {
  readonly style: ViewportStyle;
}

interface VisualViewportLike {
  readonly height: number;
  readonly offsetTop: number;
  addEventListener(type: "resize" | "scroll", listener: EventListener): void;
  removeEventListener(type: "resize" | "scroll", listener: EventListener): void;
}

const HEIGHT_PROPERTY = "--crest-visible-viewport-height";
const TOP_PROPERTY = "--crest-visible-viewport-top";

export interface VisualViewportBinding {
  destroy(): void;
}

export function bindVisualViewport(
  root: ViewportRoot,
  viewport: VisualViewportLike,
): VisualViewportBinding {
  const sync = (): void => {
    root.style.setProperty(HEIGHT_PROPERTY, `${Math.round(viewport.height)}px`);
    root.style.setProperty(TOP_PROPERTY, `${Math.round(viewport.offsetTop)}px`);
  };

  sync();
  viewport.addEventListener("resize", sync);
  viewport.addEventListener("scroll", sync);

  return {
    destroy(): void {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      root.style.removeProperty(HEIGHT_PROPERTY);
      root.style.removeProperty(TOP_PROPERTY);
    },
  };
}

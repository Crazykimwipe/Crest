import { create } from "zustand";

export type ShellScreen = "home" | "result";

interface ShellState {
  screen: ShellScreen;
  setScreen: (screen: ShellScreen) => void;
}

/** shell の画面状態。画面本体は後続タスクで接続する。 */
export const useShellStore = create<ShellState>((set) => ({
  screen: "home",
  setScreen: (screen) => set({ screen }),
}));

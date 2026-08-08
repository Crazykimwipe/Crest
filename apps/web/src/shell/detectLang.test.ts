import { describe, expect, it } from "vitest";
import { detectLang } from "./detectLang.js";

describe("detectLang", () => {
  it("detects plain english as en", () => {
    expect(detectLang("Read the model quickly.")).toBe("en");
  });

  it("detects japanese even with latin words mixed in", () => {
    expect(detectLang("PWAを使うときも速すぎたら押すだけ。")).toBe("ja");
  });

  it("treats empty text as en", () => {
    expect(detectLang("")).toBe("en");
  });
});

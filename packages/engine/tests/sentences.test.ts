import { describe, it, expect } from "vitest";
import { splitSentences } from "../src/segmenter/sentences.js";

describe("splitSentences", () => {
  it("splits japanese on 。", () => {
    expect(splitSentences("走った。転んだ。", "ja")).toEqual(["走った。", "転んだ。"]);
  });

  it("does not split inside quotes", () => {
    expect(splitSentences("彼は「行く。」と言った。", "ja")).toEqual(["彼は「行く。」と言った。"]);
  });

  it("splits english on terminal punctuation", () => {
    expect(splitSentences("It failed. We fixed it.", "en")).toEqual(["It failed.", "We fixed it."]);
  });

  it("keeps trailing fragment without terminator", () => {
    expect(splitSentences("no period here", "en")).toEqual(["no period here"]);
  });
});

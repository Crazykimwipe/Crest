import { describe, expect, it } from "vitest";
import { toAtoms } from "../src/segmenter/atoms.js";
import { BREAK_COST } from "../src/segmenter/cost.js";

describe("toAtoms", () => {
  it("keeps 自立語+助詞 together in japanese without merging their atoms", () => {
    const atoms = toAtoms("読めば進める。", "ja");

    expect(atoms.slice(0, 2)).toEqual([
      { text: "読め", start: 0, breakCost: BREAK_COST.forbidden, kind: "content" },
      { text: "ば", start: 2, breakCost: BREAK_COST.conjunction, kind: "function" },
    ]);
  });

  it.each([
    ["急がずに立ち止まる", "急がずに", BREAK_COST.phrase],
    ["自分らしいリズム", "自分らしい", BREAK_COST.phrase],
    ["確かめながら読む", "確かめながら", BREAK_COST.conjunction],
  ] as const)("keeps dependent japanese endings with their stem: %s", (text, attachedPrefix, rightBreakCost) => {
    const atoms = toAtoms(text, "ja");
    let prefixEnd = 0;
    let joined = "";
    while (prefixEnd < atoms.length && joined !== attachedPrefix) {
      joined += atoms[prefixEnd]?.text ?? "";
      prefixEnd += 1;
    }

    expect(joined).toBe(attachedPrefix);
    expect(atoms.slice(0, prefixEnd - 1).every((atom) => atom.breakCost === BREAK_COST.forbidden)).toBe(true);
    expect(atoms[prefixEnd - 1]?.breakCost).toBe(rightBreakCost);
  });

  it("keeps latin-mixed japanese function chains intact", () => {
    const atoms = toAtoms("PWAを使わずに読む", "ja");
    const texts = atoms.map((atom) => atom.text);
    const pwaIndex = texts.indexOf("PWA");
    const useStart = atoms.findIndex((atom) => atom.start === 4);

    expect(texts.slice(pwaIndex, pwaIndex + 2)).toEqual(["PWA", "を"]);
    expect(atoms[pwaIndex]?.breakCost).toBe(BREAK_COST.forbidden);
    let useEnd = useStart;
    let usePhrase = "";
    while (useEnd < atoms.length && usePhrase !== "使わずに") {
      usePhrase += atoms[useEnd]?.text ?? "";
      useEnd += 1;
    }
    expect(usePhrase).toBe("使わずに");
    expect(atoms.slice(useStart, useEnd - 1).every((atom) => atom.breakCost === BREAK_COST.forbidden)).toBe(true);
  });

  it.each([
    ["ひとまとまり", "ひと"],
    ["一まとまり", "一"],
  ] as const)("keeps a japanese content prefix with the following content word: %s", (text, prefix) => {
    const atoms = toAtoms(text, "ja");

    expect(atoms.slice(0, 2).map((atom) => atom.text)).toEqual([prefix, "まとまり"]);
    expect(atoms[0]).toMatchObject({
      text: prefix,
      kind: "content",
      breakCost: BREAK_COST.forbidden,
    });
  });

  it.each([
    ["担当者", "担当", "者"],
    ["案内板", "案内", "板"],
    ["調査票", "調査", "票"],
  ] as const)("keeps an ICU-split japanese compound noun intact: %s", (text, head, tail) => {
    const atoms = toAtoms(text, "ja");

    expect(atoms.slice(0, 2).map((atom) => atom.text)).toEqual([head, tail]);
    expect(atoms[0]).toMatchObject({
      text: head,
      kind: "content",
      breakCost: BREAK_COST.forbidden,
    });
  });

  it("does not glue a japanese compound tail across whitespace", () => {
    const atoms = toAtoms("調査 票", "ja");

    expect(atoms.map((atom) => atom.text)).toEqual(["調査", "票"]);
    expect(atoms[0]?.breakCost).toBe(BREAK_COST.inner);
  });

  it("keeps a japanese past attributive chain with the noun it modifies", () => {
    const atoms = toAtoms("横切るだけだった人", "ja");

    expect(atoms.map((atom) => atom.text)).toEqual([
      "横切る",
      "だけ",
      "だ",
      "っ",
      "た",
      "人",
    ]);
    expect(atoms.slice(0, -1).every((atom) => atom.breakCost === BREAK_COST.forbidden)).toBe(true);
  });

  it.each([
    ["短い記事", "短い", "記事"],
    ["新しい名前", "新しい", "名前"],
    ["静かな場所", "静かな", "場所"],
    ["大がかりな調査", "大がかりな", "調査"],
    ["同じ操作", "同じ", "操作"],
  ] as const)("keeps a japanese attributive with its content word: %s", (text, modifier, content) => {
    const atoms = toAtoms(text, "ja");

    expect(atoms.slice(0, 2).map((atom) => atom.text)).toEqual([modifier, content]);
    expect(atoms[0]?.breakCost).toBe(BREAK_COST.forbidden);
  });

  it("classifies an ICU-fused japanese particle chain as function", () => {
    const atoms = toAtoms("ベンチでは短い会話", "ja");

    expect(atoms.slice(0, 3).map(({ text, kind }) => ({ text, kind }))).toEqual([
      { text: "ベンチ", kind: "content" },
      { text: "では", kind: "function" },
      { text: "短い", kind: "content" },
    ]);
    expect(atoms[0]?.breakCost).toBe(BREAK_COST.forbidden);
  });

  it.each([
    ["大がかりな 調査", "大がかりな", "調査"],
    ["ベンチ では読む", "ベンチ", "では"],
  ] as const)("does not glue japanese grammar rules across whitespace: %s", (text, left, right) => {
    const atoms = toAtoms(text, "ja");

    expect(atoms.slice(0, 2).map((atom) => atom.text)).toEqual([left, right]);
    expect(atoms[0]?.breakCost).toBe(BREAK_COST.inner);
  });

  it.each([
    ["使い記事", "使い", "記事"],
    ["みんな笑う", "みんな", "笑う"],
  ] as const)("does not infer a japanese attributive from its final character: %s", (text, left, right) => {
    const atoms = toAtoms(text, "ja");

    expect(atoms.slice(0, 2).map((atom) => atom.text)).toEqual([left, right]);
    expect(atoms[0]?.breakCost).toBe(BREAK_COST.inner);
  });

  it("does not apply japanese attributive rules to english content pairs", () => {
    const atoms = toAtoms("short article", "en");

    expect(atoms.map((atom) => atom.text)).toEqual(["short", "article"]);
    expect(atoms[0]?.breakCost).toBe(BREAK_COST.inner);
  });

  it("does not apply japanese compound-tail rules to english content pairs", () => {
    const atoms = toAtoms("survey form", "en");

    expect(atoms.map((atom) => atom.text)).toEqual(["survey", "form"]);
    expect(atoms[0]?.breakCost).toBe(BREAK_COST.inner);
  });

  it("attaches japanese punctuation to the preceding phrase", () => {
    const atoms = toAtoms("開くと、次を読む。", "ja");
    const commaIndex = atoms.findIndex((atom) => atom.text === "、");

    expect(commaIndex).toBeGreaterThan(0);
    expect(atoms[commaIndex - 1]?.breakCost).toBe(BREAK_COST.forbidden);
    expect(atoms[commaIndex]?.breakCost).toBe(BREAK_COST.comma);
  });

  it("attaches english proclitics to the following content word without merging atoms", () => {
    const atoms = toAtoms("in the lab", "en");

    expect(atoms).toEqual([
      { text: "in", start: 0, breakCost: BREAK_COST.forbidden, kind: "function" },
      { text: "the", start: 3, breakCost: BREAK_COST.forbidden, kind: "function" },
      { text: "lab", start: 7, breakCost: BREAK_COST.sentence, kind: "content" },
    ]);
  });

  it("separates punctuation into its own atom", () => {
    const atoms = toAtoms("Wait, really?", "en");

    expect(atoms.map(({ text, kind }) => ({ text, kind }))).toEqual([
      { text: "Wait", kind: "content" },
      { text: ",", kind: "punct" },
      { text: "really", kind: "content" },
      { text: "?", kind: "punct" },
    ]);
    expect(atoms[1]!.breakCost).toBe(BREAK_COST.comma);
    expect(atoms[3]!.breakCost).toBe(BREAK_COST.sentence);
  });

  it("assigns Infinity breakCost between an article and its noun", () => {
    const atoms = toAtoms("the model works", "en");

    expect(atoms[0]).toMatchObject({ text: "the", kind: "function", breakCost: BREAK_COST.forbidden });
    expect(atoms[1]).toMatchObject({ text: "model", kind: "content" });
  });

  it("does not make an entire formulaic sequence unbreakable", () => {
    const atoms = toAtoms("in order to determine", "en");

    expect(atoms.map((atom) => atom.text)).toEqual(["in", "order", "to", "determine"]);
    expect(atoms[0]!.breakCost).toBe(BREAK_COST.forbidden);
    expect(atoms[1]!.breakCost).toBe(BREAK_COST.phrase);
    expect(atoms[2]!.breakCost).toBe(BREAK_COST.forbidden);
  });

  it("preserves source offsets while ignoring whitespace", () => {
    const atoms = toAtoms("  the  model", "en");

    expect(atoms.map(({ text, start }) => ({ text, start }))).toEqual([
      { text: "the", start: 2 },
      { text: "model", start: 7 },
    ]);
  });

  it("returns an empty array for empty or whitespace-only input", () => {
    expect(toAtoms("", "en")).toEqual([]);
    expect(toAtoms(" \t\n", "ja")).toEqual([]);
  });

  it("does not attach a dangling proclitic when no content word follows", () => {
    const atoms = toAtoms("move to", "en");

    expect(atoms[1]).toEqual({ text: "to", start: 5, breakCost: BREAK_COST.sentence, kind: "function" });
  });

  it("distinguishes coordination and subordinate-clause boundaries", () => {
    const atoms = toAtoms("alpha and beta because gamma", "en");

    expect(atoms[0]!.breakCost).toBe(BREAK_COST.coordination);
    expect(atoms[2]!.breakCost).toBe(BREAK_COST.conjunction);
  });
});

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

import { describe, expect, it, vi } from "vitest";
import { readClipboardText, readClipboardTextIfCurrent } from "./clipboard.js";

describe("readClipboardText", () => {
  it("preserves Japanese text with Latin words without starting any other work", async () => {
    const readText = vi.fn(() => Promise.resolve("  PWAを使うと、記事をすぐ読める。  "));

    await expect(readClipboardText({ readText })).resolves.toEqual({
      status: "success",
      text: "  PWAを使うと、記事をすぐ読める。  ",
    });
    expect(readText).toHaveBeenCalledOnce();
  });

  it("distinguishes an empty clipboard from an unavailable API", async () => {
    await expect(readClipboardText({ readText: () => Promise.resolve(" \n ") }))
      .resolves.toEqual({ status: "empty" });
    await expect(readClipboardText(undefined))
      .resolves.toEqual({ status: "unavailable" });
  });

  it("turns permission rejection into a recoverable result", async () => {
    await expect(readClipboardText({
      readText: () => Promise.reject(new DOMException("denied", "NotAllowedError")),
    })).resolves.toEqual({ status: "denied" });
  });

  it("drops a delayed clipboard result after the user changes the reading source", async () => {
    let releaseRead: ((text: string) => void) | undefined;
    let latestRequest = 1;
    const pending = readClipboardTextIfCurrent(
      { readText: () => new Promise((resolve) => { releaseRead = resolve; }) },
      1,
      () => latestRequest,
    );

    latestRequest = 2;
    releaseRead?.("古いクリップボードの文章");

    await expect(pending).resolves.toBeNull();
  });
});

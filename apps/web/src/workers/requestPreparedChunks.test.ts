import { describe, expect, it } from "vitest";
import { requestPreparedChunks } from "./requestPreparedChunks.js";
import type { MessagePort } from "./requestPreparedChunks.js";
import type { PreparedResponse } from "./engine.worker.js";
import { createDefaultProfile } from "../profile/defaultProfile.js";

type Listener<T extends Event> = (event: T) => void;

class FakePort implements MessagePort {
  sent: unknown[] = [];
  private messageListeners: Listener<MessageEvent>[] = [];
  private errorListeners: Listener<ErrorEvent>[] = [];

  postMessage(message: unknown): void {
    this.sent.push(message);
  }

  addEventListener(type: "message" | "error", listener: Listener<MessageEvent> | Listener<ErrorEvent>): void {
    if (type === "message") this.messageListeners.push(listener as Listener<MessageEvent>);
    else this.errorListeners.push(listener as Listener<ErrorEvent>);
  }

  removeEventListener(type: "message" | "error", listener: Listener<MessageEvent> | Listener<ErrorEvent>): void {
    if (type === "message") {
      this.messageListeners = this.messageListeners.filter((l) => l !== listener);
    } else {
      this.errorListeners = this.errorListeners.filter((l) => l !== listener);
    }
  }

  emitMessage(data: unknown): void {
    for (const listener of this.messageListeners) listener({ data } as MessageEvent);
  }

  emitError(message: string): void {
    for (const listener of this.errorListeners) listener({ message } as ErrorEvent);
  }
}

describe("requestPreparedChunks", () => {
  it("posts a well-formed prepare request", () => {
    const port = new FakePort();
    void requestPreparedChunks(port, { text: "hello", lang: "en", profile: createDefaultProfile("en") });

    expect(port.sent).toEqual([
      { type: "prepare", text: "hello", lang: "en", profile: createDefaultProfile("en") },
    ]);
  });

  it("resolves with the whole prepared session from the response message", async () => {
    const port = new FakePort();
    const promise = requestPreparedChunks(port, { text: "hi", lang: "en", profile: createDefaultProfile("en") });
    const payload = {
      type: "prepared",
      readerChunks: [{ text: "hi", plannedMs: 300, startsClause: true }],
      chunks: [{ text: "hi", start: 0, atoms: [], key: "hi", rightBreakCost: 0 }],
      terrain: [{
        chunkIndex: 0,
        t0: 300,
        features: { lexical: 0, syntactic: 0, surprisal: 0, information: 0, discourse: 0 },
        hasUnknownWord: false,
      }],
      frequency: { version: 1, counts: {}, totalTokens: 0 },
    } satisfies PreparedResponse;

    port.emitMessage(payload);

    await expect(promise).resolves.toEqual({
      readerChunks: payload.readerChunks,
      chunks: payload.chunks,
      terrain: payload.terrain,
      frequency: payload.frequency,
    });
  });

  it("preserves Infinity in a typed worker response across structured cloning", async () => {
    const port = new FakePort();
    const promise = requestPreparedChunks(port, {
      text: "PWAを使う。",
      lang: "ja",
      profile: createDefaultProfile("ja"),
    });
    const outbound = structuredClone(port.sent[0]);
    expect(outbound).toEqual({
      type: "prepare",
      text: "PWAを使う。",
      lang: "ja",
      profile: createDefaultProfile("ja"),
    });

    const response = {
      type: "prepared",
      readerChunks: [{ text: "PWAを使う。", plannedMs: 300, startsClause: true }],
      chunks: [{
        text: "PWAを使う。",
        start: 0,
        atoms: [{ text: "PWA", start: 0, kind: "content", breakCost: Infinity }],
        key: "pwaを使う。",
        rightBreakCost: 0,
      }],
      terrain: [{
        chunkIndex: 0,
        t0: 300,
        features: { lexical: 0, syntactic: 0, surprisal: 0, information: 0, discourse: 0 },
        hasUnknownWord: false,
      }],
      frequency: { version: 1, counts: {}, totalTokens: 0 },
    } satisfies PreparedResponse;

    port.emitMessage(structuredClone(response));

    const prepared = await promise;
    expect(prepared.chunks[0]?.atoms[0]?.breakCost).toBe(Infinity);
  });

  it("rejects with the worker's own message when preparation throws inside it", async () => {
    const port = new FakePort();
    const promise = requestPreparedChunks(port, { text: "hi", lang: "en", profile: createDefaultProfile("en") });

    port.emitMessage({ type: "prepare-failed", message: "RangeError: chunks and terrain must have the same length" });

    await expect(promise).rejects.toThrow("chunks and terrain must have the same length");
  });

  it("rejects when the worker reports an error", async () => {
    const port = new FakePort();
    const promise = requestPreparedChunks(port, { text: "hi", lang: "en", profile: createDefaultProfile("en") });

    port.emitError("boom");

    await expect(promise).rejects.toThrow("boom");
  });

  it("removes its listeners after settling", async () => {
    const port = new FakePort();
    const promise = requestPreparedChunks(port, { text: "hi", lang: "en", profile: createDefaultProfile("en") });
    port.emitMessage({ type: "prepared", readerChunks: [], chunks: [], terrain: [], frequency: { version: 1, counts: {}, totalTokens: 0 } });
    await promise;

    // a second, stray message must not throw or be observable anywhere
    expect(() => port.emitMessage({ type: "prepared", readerChunks: [], chunks: [], terrain: [], frequency: { version: 1, counts: {}, totalTokens: 0 } })).not.toThrow();
  });
});

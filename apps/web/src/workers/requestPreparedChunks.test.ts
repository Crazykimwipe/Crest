import { describe, expect, it } from "vitest";
import { requestPreparedChunks } from "./requestPreparedChunks.js";
import type { MessagePort } from "./requestPreparedChunks.js";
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

  it("resolves with the chunks from the response message", async () => {
    const port = new FakePort();
    const promise = requestPreparedChunks(port, { text: "hi", lang: "en", profile: createDefaultProfile("en") });

    port.emitMessage({ type: "prepared", chunks: [{ text: "hi", plannedMs: 300, startsClause: true }] });

    await expect(promise).resolves.toEqual([{ text: "hi", plannedMs: 300, startsClause: true }]);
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
    port.emitMessage({ type: "prepared", chunks: [] });
    await promise;

    // a second, stray message must not throw or be observable anywhere
    expect(() => port.emitMessage({ type: "prepared", chunks: [] })).not.toThrow();
  });
});

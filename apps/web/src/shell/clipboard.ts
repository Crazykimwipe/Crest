export type ClipboardReadResult =
  | { status: "success"; text: string }
  | { status: "empty" | "unavailable" | "denied" };

export interface ClipboardReader {
  readText(): Promise<string>;
}

/** クリップボードは明示操作時だけ読み、失敗を通常の貼り付けへ戻せる結果にする。 */
export async function readClipboardText(
  clipboard: ClipboardReader | undefined,
): Promise<ClipboardReadResult> {
  if (clipboard === undefined) return { status: "unavailable" };

  try {
    const text = await clipboard.readText();
    if (text.trim().length === 0) return { status: "empty" };
    return { status: "success", text };
  } catch {
    return { status: "denied" };
  }
}

/** 許可UIの待機中に入力元が変わった場合、古い読取結果を画面へ戻さない。 */
export async function readClipboardTextIfCurrent(
  clipboard: ClipboardReader | undefined,
  requestId: number,
  latestRequestId: () => number,
): Promise<ClipboardReadResult | null> {
  const result = await readClipboardText(clipboard);
  return requestId === latestRequestId() ? result : null;
}

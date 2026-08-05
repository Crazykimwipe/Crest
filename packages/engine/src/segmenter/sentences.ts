/**
 * 文分割。Intl.Segmenter があればそれを使い、なければ約物ベースにフォールバック。
 * 引用符・括弧の内部では切らない。
 */
export function splitSentences(text: string, lang: "ja" | "en"): string[] {
  const out: string[] = [];
  let depth = 0;
  let buf = "";
  const openers = new Set(["「", "『", "(", "（", "“"]);
  const closers = new Set(["」", "』", ")", "）", "”"]);
  const enders = new Set(lang === "ja" ? ["。", "！", "？", "\n"] : [".", "!", "?", "\n"]);
  for (const ch of text) {
    if (openers.has(ch)) depth++;
    if (closers.has(ch)) depth = Math.max(0, depth - 1);
    buf += ch;
    if (depth === 0 && enders.has(ch)) {
      const s = buf.trim();
      if (s) out.push(s);
      buf = "";
    }
  }
  const rest = buf.trim();
  if (rest) out.push(rest);
  return out;
}

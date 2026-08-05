#!/usr/bin/env node
// 1関数=1チャット用の文脈カートリッジを組み立てる。
// usage: node tools/cartridge.mjs "§2.2" packages/engine/src/segmenter/atoms.ts [more files...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, extname } from "node:path";

const [section, ...files] = process.argv.slice(2);
if (!section || files.length === 0) {
  console.error('usage: node tools/cartridge.mjs "§2.2" <file> [file...]');
  process.exit(1);
}

const CONTRACT = `# タスク

以下のスタブに \`not implemented\` として残されている関数を実装してください。

## 出力の契約(厳守)

- 出力は **変更したファイルの全文のみ**。差分・抜粋・「...(以下略)」は禁止
- ファイルごとに次の形式のコードブロックで囲む(パスを必ず書く)

\`\`\`ts path=packages/engine/src/xxx/yyy.ts
（ファイル全文）
\`\`\`

- 説明文はコードブロックの外に、5行以内で
- 変更していないファイルは出力しない

## 実装の規約(厳守)

- 依存パッケージを追加しない。標準の JavaScript / TypeScript のみ
- \`window\` / \`document\` / \`Date.now()\` / \`performance\` を参照しない。時刻は引数で受ける
- 純関数にする。モジュールスコープの可変状態を持たない
- 乱数を使う場合はシードを引数で受ける
- **テストを同時に書く**。既存のテストファイルの \`it.todo\` を実テストに書き換え、エッジケースを2つ以上追加する
- テストを通すためにテストを緩めない
- 仕様が曖昧で判断が必要な箇所があれば、実装せずに選択肢を提示して止まる

---
`;

function extractSection(md, key) {
  const lines = md.split("\n");
  const norm = key.replace(/^§/, "").trim();
  let start = -1, level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (!m) continue;
    if (m[2].includes(norm) || m[2].startsWith(norm)) { start = i; level = m[1].length; break; }
  }
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = /^(#{1,6})\s+/.exec(lines[i]);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return lines.slice(start, end).join("\n");
}

const lang = (p) => ({ ".ts": "ts", ".tsx": "tsx", ".md": "md", ".json": "json" })[extname(p)] ?? "";

let out = CONTRACT;

const spec = extractSection(readFileSync("docs/design-spec.md", "utf8"), section);
if (spec) {
  out += `## 仕様 (docs/design-spec.md ${section})\n\n${spec}\n\n---\n\n`;
} else {
  console.error(`warning: section "${section}" not found in docs/design-spec.md`);
}

out += `## 型定義(参照用・変更しない)\n\n\`\`\`ts path=packages/engine/src/types.ts\n${readFileSync("packages/engine/src/types.ts", "utf8")}\n\`\`\`\n\n---\n\n## 対象ファイル\n\n`;

for (const f of files) {
  out += `\`\`\`${lang(f)} path=${f}\n${readFileSync(f, "utf8")}\n\`\`\`\n\n`;
}

mkdirSync("tools/out", { recursive: true });
writeFileSync("tools/out/cartridge.md", out);
console.log(`wrote tools/out/cartridge.md (${out.length} chars, ~${Math.round(out.length / 3.2)} tokens)`);
console.log("→ この中身をチャットに貼る。返答は tools/out/reply.md に保存して apply.mjs を実行。");

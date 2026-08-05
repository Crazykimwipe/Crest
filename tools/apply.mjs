#!/usr/bin/env node
// チャットの返答(パス付きコードブロック)をファイルに書き戻す。
// usage: node tools/apply.mjs [tools/out/reply.md] [--dry]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const file = args.find((a) => !a.startsWith("--")) ?? "tools/out/reply.md";

if (!existsSync(file)) {
  console.error(`not found: ${file}\nチャットの返答をこのファイルに保存してから実行してください。`);
  process.exit(1);
}

const md = readFileSync(file, "utf8");
const re = /```[a-zA-Z]*\s+path=([^\s`]+)\n([\s\S]*?)```/g;
let m, n = 0;

while ((m = re.exec(md)) !== null) {
  const [, path, body] = m;
  if (path.includes("..") || path.startsWith("/")) {
    console.error(`skip (unsafe path): ${path}`);
    continue;
  }
  const existed = existsSync(path);
  if (dry) {
    console.log(`${existed ? "update" : "create"} ${path} (${body.split("\n").length} lines)`);
  } else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body.endsWith("\n") ? body : body + "\n");
    console.log(`${existed ? "updated" : "created"} ${path}`);
  }
  n++;
}

if (n === 0) {
  console.error("パス付きコードブロックが見つかりません。返答の形式が契約通りか確認してください。");
  console.error('期待する形式: ```ts path=packages/engine/src/xxx.ts');
  process.exit(1);
}
console.log(`\n${n} file(s) ${dry ? "would be written" : "written"}.`);
if (!dry) console.log("→ git diff で確認してから pnpm test");

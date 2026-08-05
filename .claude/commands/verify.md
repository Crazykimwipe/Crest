---
description: チャットの返答(tools/out/reply.md)を適用してテストを回す
---

Webチャットから受け取った実装を取り込みます。

1. `node tools/apply.mjs --dry` を実行し、何が書き換わるか報告する
2. 危険な内容(想定外のファイル、既存実装の削除)がないか確認する。あれば止めて報告
3. 問題なければ `node tools/apply.mjs` を実行
4. `git diff` を確認し、`CLAUDE.md` の規約に違反していないか見る
   - engine に `window` / `document` / `Date.now()` / `performance` が入っていないか
   - 依存パッケージが追加されていないか
   - テストが緩められていないか(`it.todo` のまま放置、アサーションの削除)
5. `pnpm test` と `pnpm lint` を実行
6. 結果を簡潔に報告する。落ちている場合は原因の見立てを1〜2行で

**この時点では修正しない。** 修正が必要なら `/fix` を使う。

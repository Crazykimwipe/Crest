# tools

## カートリッジ方式(エージェント枠を使わずにWebチャットで実装する)

エージェント(Codex / Claude Code)の枠が乏しく、Webチャットの枠が余っている場合の運用。
**生成はチャットで、適用と検証はローカルで**。AIの枠を消費するのは生成だけになる。

### 1. カートリッジを作る

```bash
node tools/cartridge.mjs "§2.2" packages/engine/src/segmenter/atoms.ts packages/engine/tests/segment.test.ts
```

`tools/out/cartridge.md` ができる。中身:

- 出力の契約(ファイル全文をパス付きコードブロックで返せ)
- 実装の規約(依存ゼロ、純関数、テスト先行、緩めない)
- `docs/design-spec.md` の該当セクションだけを抽出
- `types.ts`(参照用)
- 対象ファイルの現状

2000トークン前後。リポジトリ全体を渡さないので、返答が的外れになりにくい。

### 2. チャットに貼る

`cartridge.md` の中身をそのまま貼る。zipのアップロードはしない
(全体を渡すと「どこを直したか分からない返答」が返ってきて、マージが破綻する)。

### 3. 返答を書き戻す

返答をまるごと `tools/out/reply.md` に保存して:

```bash
node tools/apply.mjs --dry   # 何が書き換わるか確認
node tools/apply.mjs
git diff
pnpm test
pnpm lint                    # ← 忘れない。テストが通っても型が落ちることがある
```

**`pnpm lint` を必ず回すこと。** チャット由来のコードは実際に型チェックを通していないため、
`noUncheckedIndexedAccess` による配列アクセスの undefined チェック漏れが頻出する。
テストは緑なのに `tsc` が落ちる、という状態になりやすい。

契約通りの形式で返ってこなかった場合は `apply.mjs` が弾く。
形式を守らせるのが品質管理になっている。

### 4. 直らないときだけエージェントを使う

テストが落ちて2往復で直らなければ、そこで初めて Claude Code を起動する。
デバッグは文脈が要る作業なので、そこにこそ乏しい枠を使う。

---

## annotate/

チャンク分割のゴールドデータ生成と較正。`docs/model-workflow.md` を参照。

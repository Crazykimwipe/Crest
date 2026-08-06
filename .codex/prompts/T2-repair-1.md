直前の T2 実装 (`feat/t2-terrain`, `05398a0`) に、マージ前レビューで以下の修正が必要です。
同じ `T2 terrain` の文脈で、設計と T0 の式を変えず最小修正してください。

## 触ってよいファイル

- packages/engine/src/terrain/terrain.ts
- packages/engine/tests/terrain.test.ts

Git 管理対象として変更してよいのは上の2ファイルだけです。その他は読んでよいですが変更禁止です。
報告用 `.codex/out/T2.md` の更新だけは例外です (`.codex/out/` は gitignore 対象)。

## 修正1: lang を明示的に受け取る

公開署名を次に揃えてください。

```ts
buildTerrain(
  chunks: readonly Chunk[],
  lang: "ja" | "en",
  profile: UserProfile,
  freq: FrequencyTable,
): TerrainPoint[]
```

- `chunkLength` は Latin 文字の有無で推測せず、`lang` に基づいて日本語=文字数、英語=語数を選ぶ
- `segment()` と同様、言語は呼び出し側が明示する
- 既存テストを含む呼び出し側を新署名に揃える
- `packages/engine/src/index.ts` は既に `buildTerrain` を直接 re-export しているため、型は自動反映される。
  index.ts は変更しない。もし実際に変更が必要なら範囲外なので `QUESTION:` で停止する

## 修正2: 日本語テストを3件以上追加

最低限、次をそれぞれ独立したテストで検証してください。

1. 日本語チャンクが文字数で数えられること。必ず「PWAを使う」のような Latin 混在チャンクを含める
2. 否定検出が「まず」「はず」で誤爆しないこと
3. 漢字2文字の一般語 (例: 会社、問題) が「初出の専門語」として discourse を押し上げないこと

テストを先に追加し、既存テストは新しい `lang` 引数へ更新してください。テストを緩めないでください。

## 修正3: novel term を FrequencyTable ベースにする

- `isNovelTerm` の字種ヒューリスティック、特に `/^[\p{Script=Han}]{2,}$/` を削除する
- 内容語について、注入済み `freq.zipf()` が `undefined` または閾値未満なら novel term と判定する
- 閾値は `NOVEL_TERM_ZIPF_THRESHOLD` のような意味の明確な定数にする (例: 3.0)
- 一般的な既知語はモック FrequencyTable で閾値以上にし、初出専門語扱いされないことを検証する
- FrequencyTable は引数注入のまま。engine に頻度データを同梱しない

## 追加整理

- `NEGATIONS` の「ず」「ぬ」が「まず」「はず」などに部分一致しないよう抑える
- `buildTerrain` の `TODO(M1)` docstring を実装済みの説明へ直す
- `UNITS` の重複エントリを整理する

## 変更禁止

- T0 の式、特徴量の種類、既存の公開型 (`lang` 追加以外) を変えない
- automatized 割引率など、今回指摘されていない設計値を変えない
- `index.ts`、segment、profile、types、package.json、lockfile、依存を変更しない
- 頻度データを同梱しない
- テスト削除、アサーション削除、`it.todo` への差し戻しをしない
- マージ、別スレッドやサブエージェントの生成をしない
- user/Codex の既存 dirty 変更をステージ・コミット・上書きしない

## 検証

- `pnpm --version` = `9.12.0`
- 必要なら一時 Corepack shim を PATH 先頭へ固定する
- `pnpm lint` と `pnpm test` を両方緑にする
- 変更した指定2ファイルだけを `feat/t2-terrain` に追加 conventional commit する。マージしない
- 一時物はコミットせず、自分が作ったものだけを削除する

曖昧さや範囲外変更の必要があれば、実装せず `.codex/out/T2.md` に `QUESTION:` と選択肢を書いて停止してください。

完了時は `.codex/out/T2.md` と最終回答に、署名、lang 別 length、追加した日本語テスト、novel term 判定、
否定誤爆対策、pnpm version、lint/test、commit、未解決事項を記録してください。

直前の T1 実装 (`feat/t1-segment`, `5a6b07d`) に、マージ前レビューで以下の修正が必要です。
設計や公開インターフェースを変えず、最小の変更で直してください。

## 触ってよいファイル

- packages/engine/src/segmenter/segment.ts
- packages/engine/tests/segment.test.ts

Git 管理対象として変更してよいのは上の2ファイルだけです。その他は読んでよいですが変更禁止です。
報告用 `.codex/out/T1.md` の更新だけは例外です (`.codex/out/` は gitignore 対象)。

## 修正1: 日本語テストを3件以上追加

最低限、次をそれぞれ独立したテストで検証してください。

1. 助詞境界で切れないこと。例: 「本を読む」で「本」と「を」が別チャンクにならない
2. `FORMULAS_JA` に含まれる日本語の定型表現がチャンク内に保たれること
3. 日本語では `targetChunkLen` が文字数として働き、英語の語数とは単位が違うこと

テストを先に追加して期待する挙動を固定し、テストを緩めず実装を直してください。

## 修正2: formulaTokens のモジュールレベルキャッシュ

現状は文ごとに30個の定型表現を `toAtoms` に通しています。
`formulaTokens()` の結果を `lang` ごとにモジュールレベルでキャッシュし、同じ言語では再計算しないようにしてください。
公開インターフェース、定型表現リスト、DP の設計は変えないでください。

## 検証と環境

- `pnpm --version` が `9.12.0` であることを確認する
- 必要なら `corepack enable --install-directory <一時ディレクトリ>` の shim を PATH 先頭に固定する
- `pnpm lint` と `pnpm test` を両方緑にする
- package.json / lockfile / 依存を変更しない
- 一時物はコミットしない
- 変更した2ファイルだけを conventional commit で `feat/t1-segment` に追加コミットする。マージしない

## 禁止事項

- `atoms.ts` や `cost.ts` を含む範囲外ファイルの変更
- `Number.EPSILON` 同点判定の修正 (今回は journal に記録するスコープ外課題)
- `japaneseSegments` / `Intl.Segmenter` のホイスト (今回は journal に記録するスコープ外課題)
- テストの削除、アサーション削除、`it.todo` への差し戻し
- 依存追加、設計変更、公開インターフェース変更
- マージ、別スレッドやサブエージェントの生成

曖昧さや範囲外変更の必要があれば、実装せず `.codex/out/T1.md` に `QUESTION:` と選択肢を書いて停止してください。

完了時は `.codex/out/T1.md` と最終回答に、変更ファイル、追加した日本語テスト、キャッシュ方法、
pnpm version、lint/test 結果、commit、未解決事項を記録してください。

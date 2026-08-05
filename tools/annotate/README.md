# annotate

チャンク分割のゴールドデータ生成と、ルールベース分割器の較正。

- `raw/` — 素材の生テキスト(gitignore)
- `gold/gemini.jsonl`, `gold/chatgpt.jsonl` — 各モデルの分割結果
- `gold/consensus.jsonl` — 両者が一致した境界のみのゴールドセット
- `agreement.ts` — 一致率(境界F1, Cohen's κ)の計算 ※M1後半で実装
- `calibrate.ts` — BREAK_COST / LAMBDA のグリッドサーチ ※M1後半で実装

手順は `docs/model-workflow.md` を参照。

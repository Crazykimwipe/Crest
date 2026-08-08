# 進捗表

監督スレッドが更新する。**何かする前に必ずこれを読むこと。**

state: `todo` / `doing` / `done` / `blocked`

Phase 0: `done` — `main` 初回コミット `99865b3`、lint/test/build 合格 (2026-08-05)

| task | state | thread | branch | 修復 | 備考 |
|---|---|---|---|---|---|
| T1 segment | done | T1 segment (archived) | feat/t1-segment | 1 | merged `d1db630`。統合後 lint/test 緑 |
| T2 terrain | done | T2 terrain (archived) | feat/t2-terrain | 1 | merged `3d13ba2`。統合後 lint/test 緑 |
| T3 profile | done | T3 profile (`019fd23e-...`) | feat/t3-profile | 2 | `42b6bcf` まで完了、ゲート全合格。**人間が手動マージ**(監督スレッド不調のため) |
| T4 頻度表 | done | T4 頻度表 (`019fd636-9250-...`) | feat/t4-freq | 3 | merged `5006949`。統合後 lint/test/build 緑（engine 63 + web 7 tests） |
| T5 web足場 | done | T5 web足場 (`019fd636-95f6-...`) | feat/t5-web | 0 | merged `1b22dfc`。統合後 lint/test/build 緑（engine 63 + web 2 tests） |
| T6 読書ループ | done | T6 reader loop (`019fd6e8-10e3-...`) | feat/t6-reader | 1 | merged `b1df19d`。統合後 lint/test/build 緑（engine 63 + web 21 tests） |
| T6b ホーム入力配線+ライトモード | done | - | main(直接コミット) | 0 | Claude が直接実装・検証・コミット `68997b3`。Codex を経由せず。engine 63 + web 45 tests |
| T7-T10 | todo | - | - | 0 | 着手前に仕様を再読 |

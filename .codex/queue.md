# 進捗表

監督スレッドが更新する。**何かする前に必ずこれを読むこと。**

state: `todo` / `doing` / `done` / `blocked`

Phase 0: `done` — `main` 初回コミット `99865b3`、lint/test/build 合格 (2026-08-05)

| task | state | thread | branch | 修復 | 備考 |
|---|---|---|---|---|---|
| T1 segment | done | T1 segment (archived) | feat/t1-segment | 1 | merged `d1db630`。統合後 lint/test 緑 |
| T2 terrain | done | T2 terrain (archived) | feat/t2-terrain | 1 | merged `3d13ba2`。統合後 lint/test 緑 |
| T3 profile | done | T3 profile (`019fd23e-...`) | feat/t3-profile | 2 | `42b6bcf` まで完了、ゲート全合格。**人間が手動マージ**(監督スレッド不調のため) |
| T4 頻度表 | todo | - | - | 0 | 着手可。ライセンス要確認。判断が要る場合は HALT |
| T5 web足場 | todo | - | - | 0 | 着手可。T4 と並列可(ワークツリー分離) |
| T6 読書ループ | todo | - | - | 0 | T5 待ち |
| T7-T10 | todo | - | - | 0 | 着手前に仕様を再読 |

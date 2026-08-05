# 作業ログ

各セッションの最後に `/handoff` で追記する。新しいものが上。
このファイルがセッション間の唯一の状態。次のセッションはここから読み始める。

## 2026-08-04 (2)

- 終えたこと:
  - `docs/orchestrator.md` を新規作成。Codex アプリのスレッドオーケストレーション
    (`thread/start` / `resume` / `fork` / `archive`)を前提にした監督・実行スレッド運用
  - `.codex/queue.md`(進捗表)、`.codex/prompts/`、`docs/orchestration-log.md` を追加
  - モデル階層(Sol / Terra / Luna)と reasoning effort のタスク別割り当てを §11 に定義
  - リポジトリを FlowRead フォルダへ配置。git init は `.git/index.lock` の権限で未完了
- 次にやること: Codex に監督スレッドとして Phase 0 → T1 を実行させる
- 未解決の判断:
  - 語彙頻度表のデータソースとライセンス(T4)
  - `shouldMergeJapaneseStemContinuation` の例外の扱い
  - リポジトリ名/フォルダ名が FlowRead のまま(プロダクト名は Crest)
- 詰まった点/学び:
  - 修復は新スレッドではなく `thread/resume` が正しい。タスク内は連続・タスク間は隔離
  - モデル命名が GPT-5.6 で Sol / Terra / Luna に変わっている(nano 等は廃止)

## 2026-08-04

- 終えたこと:
  - ビルド基盤の修正(CI の frozen-lockfile 除去、`pnpm lint` を `tsc -p --noEmit` に、
    engine に vitest/typescript を devDeps 宣言、`tsconfig.build.json` 追加)。
    `pnpm install / lint / test / build` がすべて緑を実際に確認
  - `buildTerrain` に `FrequencyTable` 注入を導入(engine のデータ非同梱を守るため)
  - `AGENTS.md` を Codex 主体の運用に更新。`CLAUDE.md` と同期
  - `docs/codex-tasks.md` を新規作成(T1〜T10)
- 次にやること: Codex に T1(segment の DP)を投げる
- 未解決の判断:
  - 語彙頻度表のデータソースとライセンス(T4 で判断。再配布不可なら報告のみ)
  - `shouldMergeJapaneseStemContinuation` が content 同士の atom を結合している例外の扱い
- 詰まった点/学び:
  - 実装より先に「テストは通るが lint が落ちる」「CI が初回で落ちる」といった
    足場の不備を潰すべきだった。エージェントに渡す前に一度自分で全コマンドを回すこと

## 2026-08-02 (2)

- 終えたこと: `toAtoms` と `createScheduler` を実装(ChatGPT web + カートリッジ方式)。テスト27件が緑
- 次にやること: M1-2 `segment`(DP)。カートリッジ2枚目を生成する
- 未解決の判断:
  - 語彙頻度表のデータソース(terrain の前に決める)
  - `shouldMergeJapaneseStemContinuation` が content 同士の atom を結合している。
    「atom は結合しない」という原則の例外。活用語幹の再結合に限定されるので当面許容するが、
    ICU の分割が変わると挙動が変わるリスクがある。仕様に例外として明記するか要判断
- 詰まった点/学び:
  - 「atom を物理結合するか / Infinity で禁止するか」の仕様の矛盾を ChatGPT が発見。
    `Atom.kind` が定義できなくなるため Infinity 方式(D)に統一し、仕様書を修正した
  - **テストは通るが `tsc` が10件落ちた**(`noUncheckedIndexedAccess` の配列アクセス)。
    チャット由来のコードは型チェックを必ず別途回すこと。`/verify` がこの役割

## 2026-08-02

- 終えたこと: 設計書2枚(release-plan / design-spec)、モノレポ雛形、engine の型定義と関数シグネチャ、CI、.claude 設定
- 次にやること: M1-1 `toAtoms` の実装(design-spec §2.2 パス2)
- 未解決の判断: 語彙頻度表のデータソース(SUBTLEX / wordfreq / 自前集計)とサイズ上限
- 詰まった点/学び: なし

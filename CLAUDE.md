# Crest — implementation rules

Claude Code 向け。Codex は `AGENTS.md` を読む。
**両者の内容は同一に保つこと**(片方だけ更新しない)。

運用(モデルの割り当て、スラッシュコマンド、サブエージェント)は `.claude/README.md` を参照。

## このリポジトリ

適応型チャンクリーダー。文章を意味のまとまりで流し、ユーザーが理解できる限界の
わずか手前の速度を自動で探索し続ける。

- 仕様の正典: `docs/design-spec.md`
- ロードマップ: `docs/release-plan.md`
- 作業ログ(セッション間の状態): `docs/journal.md`
- タスク一覧: `docs/codex-tasks.md`

**作業を始める前に必ず `docs/design-spec.md` の該当セクションを読むこと。**

## 現在の状態

- `packages/engine` — 型定義完了。`toAtoms` と `createScheduler` は実装済み・テスト緑
- 未実装: `segment`(DP)、`buildTerrain`、`updateProfile`
- `apps/web` — 未着手(M2)

## 検証コマンド

```
pnpm install
pnpm lint     # tsc --noEmit。テストが通っても型が落ちることがあるので必ず両方
pnpm test
pnpm build
```

**完了の定義: `pnpm lint` と `pnpm test` が両方緑であること。** 片方だけでは完了ではない。

### 環境メモ(Windows)

- Corepack のシステム配置先は ACL により `EPERM` になる。
  `corepack enable --install-directory <一時ディレクトリ>` で shim を作って回避する
- Codex 同梱の pnpm 11.x と本プロジェクト指定の 9.12.0 が PATH で混在すると
  lint が起動に失敗する。**PATH を 9.12.0 側に固定してから実行すること**
- コマンドが落ちたら、まずコードを疑う前に `pnpm --version` が 9.12.0 かを確認する
- `pnpm` が PATH にない場合の恒久設定(PowerShell、一度だけ):

```powershell
$dir = "$env:LOCALAPPDATA\pnpm-shim"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
corepack enable --install-directory $dir
corepack prepare pnpm@9.12.0 --activate
[Environment]::SetEnvironmentVariable("Path", "$dir;" + [Environment]::GetEnvironmentVariable("Path","User"), "User")
```

  設定後はターミナルを開き直す。単発なら `npx pnpm@9.12.0 <script>` でもよい
- **必ずリポジトリのルートで実行すること。** ホームディレクトリなど外で
  `pnpm` を叩くと、ワークスペース探索が `C:\Users\<user>\My Documents`
  (旧ジャンクション)を舐めて `EPERM: operation not permitted, scandir` になる
- 開発サーバーは `pnpm dev`(ルートの script が `--filter @crest/web dev` を呼ぶ)
- 検証用サーバーが残って node が乱立したら:
  `Get-Process node | Select-Object Id, StartTime` で確認してから
  `Get-Process node | Stop-Process -Force`(他プロジェクトのサーバーも落ちる点に注意)

## 絶対に守ること

1. `packages/engine` は依存ゼロ・DOM非依存・データ非同梱の純TypeScript。
   `window` / `document` / `Date.now()` / `performance` を engine から参照しない。
   時刻は引数で受け取る。語彙頻度表などのデータは `FrequencyTable` のように注入する
2. engine の公開関数は純関数。状態は呼び出し側が持つ。乱数はシードを引数で受ける
3. 読書ループのレンダリングは React の外(`apps/web/src/reader/` は命令的コード)
4. 読書ループ内で allocation しない。レイアウト読み取り(`offsetWidth` 等)をしない
5. 読書ループで変更してよいのは `transform` と `opacity` のみ
6. 入力は `pointerdown` で反応する(`click` / `pointerup` を待たない)
7. 色は3つまで(背景・本文・アクセント1色)
8. ブレーキを失敗として表現しない(減点・エラー色・「遅い」という語を出さない)
9. **日英両対応。** テキストを扱う engine の変更には、**日本語と英語の両方のテスト**を書く。
   日本語は文節・助詞・字種の扱いが英語と根本的に別物であり、英語だけ緑でも
   日本語側にバグが残る。Latin 文字が混在する日本語(「PWAを使う」等)も必ず含める。
   言語はチャンクの中身から推測せず、`lang` 引数で明示的に受け取る

## 作業の進め方

- **1 PR = 1 タスク。** `docs/codex-tasks.md` のタスクを1つずつ
- **テストを先に書く。** 該当する `it.todo` を実テストに書き換え、エッジケースを2つ以上追加
- テストを通すためにテストを緩めない(アサーション削除、`it.todo` への差し戻し禁止)
- 依存パッケージを勝手に追加しない
- 頼まれていないファイルに手を出さない。既存の実装済みコードをリファクタしない
- 仕様が曖昧で判断が要る場合は、**実装せずに選択肢を提示して止まる**
- 仕様の方が誤っていると判断した場合は、コードより先に `docs/design-spec.md` を直し、
  その理由を PR に書く

## PR のルール

- `main` に直接コミットしない
- コミットは conventional commits (`feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`)
- PR の説明に必ず含める:
  - 対応する仕様のセクション番号
  - `pnpm lint` と `pnpm test` の結果
  - 仕様から意図的に逸脱した点があればその理由
  - 判断に迷って選択した箇所(レビューで確認すべき点)

## 用語

| 語 | 意味 |
|---|---|
| chunk | 意味のまとまり。表示の1単位 |
| atom | チャンクを構成する最小単位。**物理的に結合しない**。接着は `breakCost = Infinity` で表現 |
| terrain | チャンクごとの予測処理時間の系列。地形の高さ = 予測処理時間 |
| cruise | 巡航速度倍率 |
| brake | ユーザーが「速すぎる」と入力した瞬間 |
| automatized | そのユーザーが自動処理できる状態に達したチャンク |
| ladder | チャンクの自動化段階 (new → seen → stable → automatized) |

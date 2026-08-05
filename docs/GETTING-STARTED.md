# 開始手順(ローカル Codex 版)

このリポジトリの運用方式は `docs/orchestrator.md` を参照。
Codex に監督スレッドとして Phase 0 から実行させる場合、以下は監督が自動で行う。

## 0. git を初期化する

```bash
git init
git add -A
git commit -m "chore: scaffold crest monorepo, engine skeleton and agent docs"
git branch -M main
```

## 1. 依存を入れる

```bash
corepack enable
pnpm install
```

## 2. 動くことを確認する

```bash
pnpm lint     # tsc --noEmit
pnpm test     # 27 passed / 15 todo
pnpm build
```

3つとも緑になるはず。ここが緑でない状態でエージェントを走らせない。

## 3. Codex を起動して T1 から

このフォルダで Codex を起動し、最初のプロンプト:

```
docs/codex-tasks.md の T1 を実装してください。
着手前に AGENTS.md と docs/design-spec.md §2.2 を読むこと。

触ってよいのは packages/engine/src/segmenter/segment.ts と
packages/engine/tests/segment.test.ts の2ファイルだけです。
atoms.ts と cost.ts は完成済みなので変更しないでください。

完了の条件は pnpm lint と pnpm test が両方緑であることです。
仕様が曖昧で判断が要る箇所があれば、実装せずに選択肢を提示して止まってください。
```

タスクごとにブランチを切る:

```bash
git switch -c feat/t1-segment
# Codex に作業させる
git add -A && git commit -m "feat: implement segment with boundary-cost DP"
```

## 4. 各タスクの後

```bash
pnpm lint && pnpm test    # 両方緑か
git diff main             # 触ってはいけないファイルに触れていないか
```

問題なければ `main` にマージして次のタスクへ。

## 5. GitHub に上げる(任意・後でよい)

ポートフォリオとして公開する時に:

```bash
# GitHub で public リポジトリを作成(README/gitignore/license は追加しない)
git remote add origin git@github.com:<あなたのID>/crest.git
git push -u origin main
```

ローカルで Codex を回すだけなら GitHub は不要。ただし CI(`.github/workflows/ci.yml`)は
push して初めて動くので、早めに上げておくと壊れに気づきやすい。

## 6. 詰まったら

- `pnpm test` は緑だが `pnpm lint` が落ちる → 配列アクセスの undefined チェック漏れが定番
- Codex が2往復で直せない → Claude Code に切り替える(`.claude/README.md` を参照)
- 仕様と実装のどちらが正しいか分からない → `docs/journal.md` の「未解決の判断」に書いて先へ進む

## 7. セッションを終えるとき

`docs/journal.md` の先頭に3行書く。終えたこと / 次にやること / 未解決の判断。
これが次回の唯一の出発点になる。

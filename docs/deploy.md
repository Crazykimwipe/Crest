# Cloudflare Pages へのデプロイ

公開URL: <https://crest-reader.pages.dev/>

Crest はバックエンドを持たない静的な Vite SPA として Cloudflare Pages に配信する。
Pages プロジェクト名は `crest-reader`、production branch は `main`。

## ビルド設定

リポジトリルートから実行する。

| 項目 | 値 |
|---|---|
| Node.js | 22 |
| package manager | pnpm 9.12.0 |
| install | `pnpm install --frozen-lockfile` |
| build | `pnpm --filter @crest/web build` |
| output directory | `apps/web/dist` |

ローカルでは、Windows の pnpm 混在を避けるため次の形で検証できる。

```powershell
npx pnpm@9.12.0 install --frozen-lockfile
npx pnpm@9.12.0 lint
npx pnpm@9.12.0 test
npx pnpm@9.12.0 build
```

`wrangler.jsonc` は Direct Upload とローカル Pages 実行で同じ出力先を使うための設定。
`compatibility_date` は Wrangler 4.120.0 同梱 runtime が受理する最新日
`2026-08-08` に固定している。

## SPA fallback

Cloudflare Pages は、出力の最上位に `404.html` がなければ SPA と判定し、存在しない
パスをルートの `index.html` へ返す。Crest はこの組み込み動作を使う。
`/* /index.html 200` の `_redirects` は現行 Wrangler では無限ループとして無効になるため
追加しない。仕様は [Serving Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/#single-page-application-spa-rendering) を参照。

確認例:

```powershell
Invoke-WebRequest https://crest-reader.pages.dev/reader/deep-link -UseBasicParsing
```

`StatusCode` が `200` で、本文がルートと同じ `index.html` なら合格。

## Direct Upload

Cloudflare へログイン済みの端末では、ビルド後に次を実行する。

```powershell
npx --yes wrangler@4.120.0 whoami
npx --yes wrangler@4.120.0 pages deploy apps/web/dist --project-name crest-reader --branch main
```

初回だけプロジェクト作成が必要。

```powershell
npx --yes wrangler@4.120.0 pages project create crest-reader --production-branch main
```

2026-08-09 の初回配信では7ファイルをアップロードし、production deployment
`1f0884c7-ceef-4f94-b674-6238ba6262de` が成功した。その後、スワイプ面修正
`7a8e5a3` を deployment `4fa54da8-179a-49b2-9996-b58d208b6e0c` として再配信した。
安定URLのほか、個別URL <https://4fa54da8.crest-reader.pages.dev/> でも確認できる。

## PWA / オフライン確認

本番は HTTPS で `/sw.js` を登録する。Service Worker は network-first で同一originの
成功レスポンスを `crest-shell-v2` に保存し、ネットワーク失敗時は要求URL、続いて
ルートのキャッシュへフォールバックする。

自動確認では production build を `wrangler pages dev` で配信し、次を確認した。

1. `/reader/deep-link` が `200` でホーム画面を表示する
2. サンプル読書を開始でき、console error/warn がない
3. サーバーを停止して同じ深いURLを再読込してもホーム画面が表示される

公開originでも一度オンラインで開いた後、ブラウザの DevTools で次を確認する。

1. <https://crest-reader.pages.dev/> を開き、Application → Service Workers で
   `/sw.js` が `activated and is running` になるまで待つ
2. 一度オンラインで再読込する
3. Network → throttling を `Offline` にして再読込する
4. ホーム画面と「サンプルで試す」が表示されることを確認する
5. throttling を `No throttling` に戻す

## GitHub Actions からの自動デプロイ

GitHub リポジトリは <https://github.com/Crazykimwipe/Crest>、`origin/main` が公開版の
ソース。Cloudflare Pages は Direct Upload で作成済みのため、Git integration の別
プロジェクトへ移行せず、`.github/workflows/ci.yml` から同じ `crest-reader` へ配信する。

`main` への push では次の順に実行する。

1. pnpm 9.12.0 で frozen install
2. lint / test / build
3. すべて成功した場合だけ production build を `crest-reader` へ Direct Upload

GitHub の repository secrets には次の2値が必要。値そのものはリポジトリへ記録しない。

- `CLOUDFLARE_API_TOKEN`: 対象アカウントの Cloudflare Pages Edit だけを持つ専用トークン
- `CLOUDFLARE_ACCOUNT_ID`: Pages プロジェクトを所有するアカウントID

失敗時は GitHub の Actions タブで `ci` を確認する。Cloudflareへの配信は `test` jobの
成功後にだけ始まるため、lint・test・buildの失敗した版は公開されない。

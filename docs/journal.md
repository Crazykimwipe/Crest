# 作業ログ

各セッションの最後に `/handoff` で追記する。新しいものが上。
このファイルがセッション間の唯一の状態。次のセッションはここから読み始める。

## 2026-08-10

- ホームを説明ページと入力画面に分断せず、LPから実際の読書体験へ直接入れる一続きの
  プロダクト導線へ再構成した。Blueを既定に保ち、アカウント不要・日英対応・端末内処理、
  意味単位、地形、反応による適応、未計測の効果まで、実装済みの事実だけで説明する。
  固定秒数や架空の効果・利用実績は表示しない
- ホームの日本語見出しは意味句単位の改行へ変更し、320 / 390 / 768 / 1440pxで
  横overflowなしを確認。モバイル編集中は説明部を畳み、visual viewport内の本文欄と
  2つの操作を残す。390×430pxでも「キーボードを閉じる」が1行で収まる
- 約500字の日本語サンプルと長い英語サンプルへ更新。明示操作でだけクリップボードを
  読み、拒否・空・遅延応答を安全に扱う。解析準備中は本文・言語・読書操作を固定し、
  読了/中断後は同じ文章を最初から再読できる
- 保存済みprofileの負のfeature weightで地形が最小時間へ張り付く原因を修正した。
  SGD更新時と旧保存値の読込時に重みを0〜4へ制限し、速度と統計は保持する。
  Chromeの既存profileで70点中66種類の高さ、稜線差72pxを確認した
- Service Workerはbuild済みHTMLからJS/CSS/manifest/icon/engine Workerを列挙して
  必須assetとしてprecacheする。失敗時はinstallを拒否し、即時takeoverを避け、
  Crest以外のcacheと将来のAPI応答を保持しない。fresh originで一度online起動後に
  配信serverを停止し、深いURLを含むapp shellがofflineで再表示されることを確認した
- 検証: pnpm 9.12.0固定でlint緑、engine 100 + web 157 = 257 tests緑、
  production build緑、`git diff --check`緑。Chrome console error/warnなし
- 実機確認が必要: iPhone Safariの実キーボード、safe-area、URLバー伸縮、および
  文字/余白/地形の各位置からのタップ・長押し・上フリックの手触り

## 2026-08-09

- 終えたこと: 公開版で再現した「遅い」「日本語の切れ目が不自然」を、読書体験の
  制御系としてまとめて修正した。
  - 日本語のコールドスタートを300→480文字/分へ上げ、実開始を0.90×→1.44×にした。
    上スワイプ/↑の明示加速は自動階段の+2%から分離して1回+12%にし、読書中の地形横へ
    現在倍率を常時表示する。Chrome実測で1操作が1.92×→2.15×へ変化した
  - 日本語の`ず/ぬ/ながら/らしい`を依存語として語幹へ接着し、読点を直前文節へ付け、
    読点をまたがない最大3文節にDP候補を制限した。サンプルは
    `急がずに立ち止まってよい。`、`自分らしいリズムが生まれる。`となり、問題の
    `急が｜ずに`と`自分｜らしい`を解消した
  - 共有キーだった個人モデルを`crest:profile:v2:ja/en`へ分離。旧キーは目標長が
    対象言語と一致するときだけ移行し、未調整の日本語300は新基準480へ上げる
- 実ブラウザ検証: Chromeのデバイス寸法390×844で横overflow 0、速度表示が地形外に
  収まり、ホーム→日本語サンプル→明示加速→リザルトを完走。リザルト各要素の右端は
  390px以内。開発サーバー由来のVite WebSocket警告1件以外にアプリ由来のerror/warnなし
- 最終検証: pnpm 9.12.0固定でlint緑、engine 72 + web 118 = 190 tests緑、
  production build緑、`git diff --check`緑

- 終えたこと: GitHub と Cloudflare Pages の公開経路を接続した。
  - public repository `Crazykimwipe/Crest` を作成して `origin/main` をpushした
  - `7a8e5a3` を production deployment
    `4fa54da8-179a-49b2-9996-b58d208b6e0c` として手動再配信し、安定URLと深いURLの
    HTTP 200、公開CSSの `.reader-shell` に `touch-action: none` と
    `overscroll-behavior: none` が含まれることを確認した
  - 初回Actions失敗は `pnpm/action-setup` の `version: 9` と
    `packageManager: pnpm@9.12.0` の二重指定が原因と確定。workflow側の指定を削除し、
    frozen install・lint・test・buildの成功後だけ同じDirect Uploadプロジェクトへ
    自動配信する構成にした
  - GitHubには対象アカウントのCloudflare Pages Editだけを持つ専用トークンと
    account IDをrepository secretsとして登録した。値はリポジトリへ保存していない

- 終えたこと: `docs/next-task.md` B の速度探索と明示加速を実装した。
  - セッション最初のブレーキまでは3秒ごとに+4%、最初のブレーキ以降は8秒ごとに
    +2%へ固定する二段階の階段法にした。engineとreader loopで同じ定数・分岐を使う
  - 読書面の上方向48px以上かつ縦方向優勢のスワイプを+2%の明示加速として追加。
    pointerdownの即時応答は維持し、スワイプ確定時にその暫定ブレーキを速度・ログ・
    初回ブレーキ状態から取り消して、`accel_step`だけを残す
  - 既存の`ArrowUp`加速をテストで確認し、読書画面の操作説明へスワイプとともに表示した
  - ChromeをCSS viewport 390×844に補正し、操作説明は2行37.4px、footerは61.4px、
    地形はy=720.5からで重なりなし、横overflow 0を確認。日英サンプルと`ArrowUp`後も
    読書が継続し、console error/warnなし
  - Chrome自動操作のdragは350msを超えて長押し扱いになるため、短い上スワイプの分類は
    手動時刻を使うユニットテストで確認。実iPhoneでの指の感触は未検証
  - 最終検証: pnpm 9.12.0固定でlint緑、engine 64 + web 113 = 177 tests緑、
    production build緑、`git diff --check`緑

- 終えたこと: `docs/next-task.md` C+D の読書中の手応えと情報整理を実装した。
  - 通常モーションでは現在チャンクを進行に合わせて最大約4px上へ流し、opacityを
    小さく減衰する。ブレーキ時は中央チャンクを沈ませ、地形の現在地を8px後ろへ引き、
    事前生成済みの5段階transformでスプリング状に戻す
  - reduced-motionでは追加の移動を行わず、既存のopacity応答だけを残す
  - 読書開始2秒後にCREST・操作説明・「終える」をopacity/transformで隠し、
    pointerdownで再表示する。非表示中はpointer-eventsを外して画面全域で復帰できる
  - テーマ切替を読書画面から外し、ホームとリザルトだけに残した
- 実ブラウザ検証:
  - 390×844のreduced-motionで2秒後にheading/footer opacity 0、テーマ切替0件、
    文章・地形・残り時間だけが残り、画面タップ後にheading/footer opacity 1へ復帰
  - 通常モーションで文章のtransform/opacityが進行に合わせて変化し、ブレーキ直後の
    中央チャンクopacityが0.951から0.72へ変化。95チャンクの地形高低差は72/80px
  - 短い英文は開始から871msで、最終チャンク表示+420msの一拍を経て自然にリザルトへ遷移。
    リザルトではテーマ切替が再表示され、console error/warnなし
- 最終検証: pnpm 9.12.0固定でlint緑、engine 63 + web 107 = 170 tests緑、
  production build緑、`git diff --check`緑。`packages/engine`の変更なし

- 終えたこと: `docs/next-task.md` B の読書中地形を、説明ラベル付き二段ナビから
  横に流れる一本の地形へ作り直した。
  - 現在地は左30%に固定。走破済みは面、未読は輪郭線、`T0`上位25%程度は
    稜線上の小さな印で予告する。進捗数値を削除し、残り時間だけ地形外に残した
  - 地形パス・予告印・全indexのtransformと数字リールを初期化時に生成し、
    読書ループ中の書き込みをtransform/opacityだけにした
  - reduced-motionでは地形を静止し、現在地マーカーと走破面の境界だけを瞬間移動する
- 実データ検証:
  - 日本語74チャンク(Latin混在を含む): 稜線高低差72/80px、予告印19、
    reduced-motionでtrack transformなし・marker transformあり
  - 英語45チャンク: 稜線高低差72/80px、予告印12、通常モーションで
    track transformが右から左へ変化し、現在地は左30%に固定
  - 390×844で横overflowなし、地形80px、説明ラベル・進捗数値なし、console error/warnなし
  - 日英とも十分な起伏があるため、`preserveAspectRatio`、正規化、`buildTerrain`の式は
    変更していない。`packages/engine`の変更なし

- 終えたこと: next-task A の長押し時に3チャンクが重なる不具合を修正。
- 実測した原因:
  - `prefers-reduced-motion: reduce` が有効な実ブラウザでは、通常時の3層がすべて
    `matrix(1, 0, 0, 1, 0, 0)` だった。チャンク自体は `font-size: 38.4px`、
    `line-height: 48px`、実高 `47.99px`、`white-space: nowrap` で、CSSの
    `calc()` や行間不足は原因ではなかった
  - renderer は `held` で前後層を opacity `0.55` に戻す一方、transform は
    reduced-motion 分岐を優先して3層とも0pxに固定していた。そのため、長押し時だけ
    同一点にある3層が同時に見えて重なっていた
- 対処: `held` の静的な3層配置を reduced-motion より優先した。アニメーションは
  増やさず、長押し中だけ `-82.56px / 0px / 82.56px` に即時配置する。
- 実ブラウザ検証: 350ms超のpointer長押しで `held` 呼び出しを採取し、3層の
  computed transform が `-82.56px / 0px / 82.56px`、opacity が
  `0.55 / 1 / 0.55` で分離することを確認。reader viewport は
  y=183.28〜471.28、terrain strip は y=624〜672 で重なりなし。
  Console error/warn なし。通常/reduced-motion双方でheld transformが3種類になる
  rendererテストを追加した
- 終えたこと: next-task B の初見導線・読書情報・継続情報を実装。
  - B1: ホームに「サンプルで試す」を追加。自動/日本語はLatin混在の日本語、
    English選択時は英語を即開始する。実際の分割器で日英とも20〜40チャンクを検証
  - B2: 地形内に進捗率と現在速度を反映した推定残り時間を追加。初期化時にsuffix sumと
    固定digit nodeを生成し、rAF中は数値演算、既存textContent、marker transformだけを
    更新する。同値frameでは書き込みを行わない
  - B3: `UserProfile.baseSpeed` はWPM相当の絶対値、300=`1.00×`と仕様へ明記。
    読了時の巡航倍率を絶対値に変換して保存し、次回は倍率へ戻してreader側で90%開始。
    中断時は以前の値を保つ。engine型・実装の変更なし
  - B4: 言語別の直近読了metricsを`crest:last-session:v1`へ最小保存し、リザルトの
    巡航/チャンク毎分に前回比を追加。初回は非表示、負差も本文色・低opacityで表示
- 実ブラウザ検証: サンプル1クリックで日本語読書へ遷移し、進捗5%・残り9秒を確認。
  English選択も英語サンプルへ切替。390×844で横overflowなし、進捗/残りを視認。
  次回巡航は前回値の90%から始まり、リザルトの`前回比 -10%`が本文色・opacity 0.55、
  Console error/warnなしを確認
- 終えたこと: next-task C。初見・迷い・継続・片手・アクセシビリティの6提案を
  `docs/ux-proposals.md`に記録。実装はしていない。実画面監査で見つけた
  「100%になっても終える操作までリザルトへ移らない」点を最優先候補にした
- 追記対応:
  - 読書中の地形を、全体位置を示す24pxのoverviewと現在地±10チャンクを示す
    48pxのfocusの二段構成へ変更。現在地と周辺の山谷を同時に読めるようにした。
    focusの移動・拡大率は初期化時に全index分を計算し、rAF中は既存要素の
    transformだけを更新する
  - テーマをDark / Warm / Blueの明示選択へ変更し、読書中・リザルトでも切替可能にした。
    旧`light`保存値はWarmへ移行。Blueは白`#F7FAFF`・濃紺`#13243A`・青`#2563EB`
  - 実ブラウザでBlueの3変数、選択状態、72px=24px+48pxの地形DOM、全体/現在地周辺の
    ラベル、overview/focus両markerの移動、横overflowなしを確認
- 最終検証: pnpm 9.12.0固定でlint緑、engine 63 + web 102 = 165 tests緑、
  production build緑、`git diff --check`緑。`packages/engine`の変更なし
- 終えたこと: next-task A の「読む」が失敗する不具合を修正。
- 原因:
  - `sw.js` が開発中も全GETを cache-first で保持していた。Chrome の
    `localhost:5173` では旧 `App.tsx` と現在の Worker 側モジュールが混在し、
    Worker 境界だけが版ずれして失敗していた
  - 同じソースを新規 origin (`localhost:5174`) で開くと英語が正常に流れ、
    失敗する5173でも Worker 本体と日英seedのリクエストは到達していた。
    engine の計算不良や Worker のモジュール解決失敗ではない
- 対処:
  - 開発時は Service Worker を登録せず、同一originの既存登録を解除する
  - 本番 Service Worker は `crest-shell-v2` とし、network-first + offline時cache
    fallbackへ変更。古いcache-first Workerも更新後の再読込で脱出できる
  - Workerの型どおりの応答を `requestPreparedChunks` が処理すること、および
    Latin混在日本語チャンクの `breakCost: Infinity` が構造化複製で保たれることを追加検証
- 検証: pnpm 9.12.0 固定で lint 緑 / engine 63 + web 72 = 135 tests 緑。
  Chrome `localhost:5173` で英語・日本語とも読書画面へ遷移し、チャンク進行と
  Console error/warn なしを確認
- 終えたこと: next-task B の読書中地形ストリップを実装。
  - 読書開始時に `buildTerrainGeometry()` で48pxのSVG稜線・塗りと、全indexの
    marker transformを一度だけ生成。rAF中はindexが変わった時だけ既存markerの
    `transform` を更新し、node生成・レイアウト読み取り・文字列生成をしない
  - reduced-motionではmodifier classとmedia queryの両方でtransitionを無効化
  - fake DOMテストでnode再利用、同indexの書き込み抑止、空/1チャンクを検証
- 終えたこと: next-task C の実データ目視確認。長めの英文を43チャンク流し、
  2箇所でブレーキを入力。読了地形は y=4〜116 (120px中の高低差112)、
  ブレーキ痕は x=121.9 / 304.8 の別位置で稜線上に判読できた。
  平坦化も痕の重なりもないため、正規化やengine式は変更しなかった
- 最終検証: pnpm 9.12.0 固定で lint 緑 / engine 63 + web 76 = 139 tests 緑 /
  production build 緑。`packages/engine` の変更なし、`git diff --check` 緑
- 次にやること: T9 図鑑・クリアチェッカー。着手前に仕様範囲を切り出す

## 2026-08-06

- 終えたこと: T1-T3の監督記録を `de49769` でコミット。T4/T5を分離ワークツリーで並列起動
- 次にやること: T7地形描画。着手前に `docs/design-spec.md` の該当節を再読する
- 解決した判断:
  - T4: 汎用頻度表への依存を減らし、日英の静的種リストと端末内蓄積を合成する2層構成へ変更。
    hermitdave/FrequencyWords はLICENSE/READMEで処理済みデータの再配布を実装前確認する
  - T5: `toAtoms` は内部実装のまま公開しない。完了条件を公開 `segment` のimportテストへ修正
- 終えたこと: engine公開API `9109eb0` とT5 web足場 `1b22dfc` を統合。
  mainで lint/test/build 緑（engine 63件 + web 2件）
- 終えたこと: ユーザー許可でT4修復3を実施。未使用の `FrequencyTable.size` を
  `d6cc52c` で削除し、語の正規化をNFKC→小文字化の単一経路へ統一。
  T4を `5006949` で統合し、mainで lint/test/build 緑（engine 63件 + web 7件）
- 終えたこと: T6読書ループを `b1df19d` で統合。DOM-free状態機械、固定3-span
  renderer、pointerdownブレーキ、350ms長押し、正味−18%再開、3チャンクwarmup、
  自動加速を実装。mainで lint/test/build 緑（engine 63件 + web 21件）
- 未検証: iPhone Safari実機での60fps・手触り計測は仕様どおり別の手動確認

## 2026-08-09

- 終えたこと: 公開(https://crest-reader.pages.dev/)、README のケーススタディ化、
  実機で見つかったレイアウト不具合の修正 `f49ec5d`
- 次にやること: 速度の調整手段(B)とスマホでの入力(C)。`docs/next-task.md` 参照
- 未解決の判断:
  - README の「実測」が空欄。自己実験のデータが要る
  - 分割の較正(`tools/annotate/`)が未実行。gold/ が空のまま
  - プロファイルの履歴が残らない(現在の状態しか保存していない)。
    推移をグラフ化するには日次のスナップショットが要る
- 詰まった点/学び:
  - **長押しの重なりは実機デバッグ無しで特定できた。**
    原因はイージングのオーバーシュート(制御点 y = 1.2)で、
    間隔が戻るときに通常より内側へ食い込む一方、不透明度は先に上がり切っていた。
    「実機でしか分からない」と決めつける前に、CSS の時間軸を疑うべきだった
  - 指示に「実機で確認すること」と書いた結果、Mac が無い環境で
    実行スレッドが着手不能になった。**環境で不可能な検証を必須要件にしない。**
    代替手段と、人間へ回す確認事項を最初から示すこと

## 2026-08-08 (2)

- 終えたこと:
  - 表示バグ修正(層の重なり・2行・日英切替)`d3c7d20`
  - **学習ループを閉じた** `4c647f4`。updateProfile の配線、UserProfile と
    個人頻度カウントの永続化、読了画面(地形の稜線 + ブレーキ痕)
  - lint 緑 / 131 tests 緑 / build 緑
- 次にやること:
  - 実機で触って手触りを評価。特に読了画面の地形が意味のある形になっているか
  - T8 読書中の地形ストリップ(terrainPath.ts を再利用できる)
  - T9 図鑑・クリアチェッカー
- 未解決の判断:
  - `startSpeed` が常に 1 固定。前回セッションの巡航速度を引き継いでいない。
    profile.baseSpeed に保存して復元すべきだが、単位(WPM か倍率か)の
    整理が要る
  - 長いチャンクが1行に収まらない場合、engine の MAX_LEN_MULTIPLIER(2.5)を
    下げるのが正しい対処。現状は nowrap で溢れさせている
  - localStorage の stats 上限 5000 は根拠のない初期値
- 詰まった点/学び:
  - **部品が全部揃っていても、輪がつながっていなければプロダクトは主張を
    満たさない。** engine の updateProfile はテストまで通っていたのに、
    アプリからは一度も呼ばれず、毎回白紙から始まっていた。
    「実装済み」と「動いている」は別物
  - 頻度表への記録順で、T3 と同型の目的変数リークを踏みかけた。
    「観測を記録する前に予測する」は横断的な原則として効く

## 2026-08-08

- 終えたこと: T6 完了に続き、T6b(ホーム画面の入力配線+ライトモード)を
  Claude が直接実装・検証・コミット(`68997b3`)。Codex を経由せず、
  スクラッチコピーで lint/test/build を全緑確認してから本体へ反映
- 次にやること: 実機で触って手触りを評価(速度・ブレーキ・3層の見え方・配色)。
  必要なら .claude/agents/reader-feel.md(Fable)で微調整。
  その後 T7(地形の描画)
- 未解決の判断:
  - UserProfile と個人頻度カウントの永続化方式(localStorage vs idb-keyval)。
    T6b では意図的に先送り、次のセッションで毎回既定値から始まる
  - defaultProfile の weights=1.0(全特徴量均等)は根拠のない初期値。
    T3 の SGD が学習で動かしていく前提
  - .git に Windows マウント越しの stale lock が複数残っている。
    rm では削除できないが mv では退避できる。git 操作自体は動くが、
    Windows 側での掃除(Remove-Item -Force)を推奨
- 詰まった点/学び:
  - Codex app が長い日本語メッセージ・複雑な往復で不安定になる場面が続いたため、
    今回は Claude が実装からコミットまで一気通貫で行った。
    こういう切り替えも運用の選択肢として有効
  - このマウントは unlink が EPERM でも rename は通ることがある。
    stale lock に当たったら rm ではなく mv を先に試す

## 2026-08-05 (2)

- 終えたこと: T1/T2/T3 完了。engine の中核(分割・地形・学習)が全部実装済み、
  テスト63件全緑、`it.todo` ゼロ
- 次にやること: T4(語彙頻度表)と T5(apps/web 足場)。依存なしで並列可
- 未解決の判断:
  - 語彙頻度表のデータソースとライセンス(T4)
  - `NOVEL_TERM_ZIPF_THRESHOLD = 3` は初期値、較正余地あり
  - lexical と discourse が未知語で相関する(較正時に重みを独立に解釈できない)
  - λ に敏感なテストがあり、較正時は境界F1を正とする
  - `atoms.ts` の `Intl.Segmenter` がホイストされていない
- 詰まった点/学び:
  - Codex app が長い日本語メッセージで `agent loop died unexpectedly` を頻発。
    監督スレッドを2度失った。**状態をリポジトリに置いていたため作業は無傷**。
    短いメッセージに分ける、監督を経由せず実行スレッドへ直接送る、で回避できる
  - 学習の核は「テストが通っても静かに間違う」箇所が多い。
    打ち切り観測、時間順の帰属、目的変数リーク——3つとも実装は自然に見えて誤っていた

## 2026-08-05

- 終えたこと: Phase 0 合格(git init `99865b3`、pnpm install、lint/test/build すべて緑)。
  監督スレッドによる運用を開始
- 次にやること: `T3 profile` の agent loop が復旧後、同じスレッドを Terra + xhigh で resume し、時系列バグを修復して再検証する
- 未解決の判断:
  - 語彙頻度表のライセンス(T4)
  - 日本語活用語幹の atom 結合例外
  - `atoms.ts` の `japaneseSegments` が呼び出しごとに `Intl.Segmenter` を生成している。
    長文で無視できないコストになるため、後のタスクでインスタンスをホイストする
  - `segment.ts` の同点判定が `Number.EPSILON` の絶対比較で、コストが大きいと
    「同点ならチャンク数が少ない方」の意図が働かない
  - `isNovelTerm` を頻度ベースにしたことで、未知語が lexical (1.0に張り付く) と
    discourse (初出専門語) の両方を押し上げる。仕様上は別の特徴量だが駆動要因が
    共通なので相関する。T3 の層2で重みを学習する際、この2つの重みは独立に
    解釈できないため、較正時に注意する
  - `NOVEL_TERM_ZIPF_THRESHOLD = 3` は初期値。実測データで較正の余地あり
  - T3 の `updateProfile(profile, events)` は、現行 `ReadEvent` だけでは
    `Chunk.key`、`TerrainPoint.t0`、`ChunkFeatures` を復元できない。
    人間判断で `chunks: readonly Chunk[]` と `terrain: readonly TerrainPoint[]` を
    第3・第4引数として渡す方式を採用した。既存型を再利用し、新しいタプル型は作らない。
    `ReadEvent` はログ形式を特徴量変更から切り離すため変更しない
  - `ewmaTime` の観測は打ち切りデータとして扱う。ノーブレーキは必要時間が
    `plannedMs` 以下という上界観測なので下げる方向にのみ、ブレーキは必要時間が
    `plannedMs` より大きいという下界観測なので上げる方向にのみ更新する。
    対称平均にすると、速度上昇で短くなった `plannedMs` を「簡単になった」と誤認し、
    さらに速度を上げる自己強化ループになるため禁止する
  - T3 初回実装は brake/blame を `chunkIndex` に集約しており、同じ index の再表示時に
    1件の brake が全 shown 出現へ重複適用される。1回で複数段降格・EWMA複数更新・
    SGDクレジット過大計上になるため、event配列上の shown 出現へ時系列で帰属させる必要がある
  - 修復2回目を同じ `T3 profile` へ Terra + xhigh で送ろうとしたが、Codex app が
    `failed to update thread settings: internal error; agent loop died unexpectedly` を2回返し、
    新しい修復ターンは開始されなかった。スレッドとブランチを保持して復旧待ち
  - `segment` の期待チャンク分割をハードコードしたテストは `cost.ts` の `LAMBDA` に敏感。
    特に「だけでなく」は1チャンクと2チャンクのコスト差が 6.5 対 6.6 で、
    `formulaBonus` がなければ逆転する。今後ゴールドデータで λ を較正する際の正解は
    テスト期待値ではなく境界F1なので、期待値を較正後の分割に合わせて更新する。
    ただし「Infinity で切らない」「定型表現が保たれる」等の不変条件は緩めない
- 詰まった点/学び: Windows で corepack が EPERM、Codex 同梱 pnpm 11.x と指定版 9.12.0 の
  PATH 混在で lint が起動失敗。**AGENTS.md の「環境メモ」に固定した**ので次スレッドは踏まない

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

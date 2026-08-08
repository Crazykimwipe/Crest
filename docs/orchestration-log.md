# オーケストレーション記録

`docs/orchestrator.md` の手順に従い、監督スレッドが各タスクの結果を追記する。
新しいものを下に足していく(journal とは逆順)。

<!-- ここから追記 -->

## Phase 0 — ブートストラップ

- 実施日: 2026-08-05
- git: `main` で初期化、root commit `99865b3` (`chore: initial commit`)
- Corepack: システム配置先は ACL により `EPERM`。一時 shim を `corepack enable --install-directory` で生成し、指定版 pnpm `9.12.0` を使用
- install: `pnpm install` 成功。lockfile 差分なし
- lint: 緑
- test: `27 passed | 15 todo`
- build: 緑
- 判定: Phase 0 合格。T1 は未着手

## T1 segment

- スレッド: `T1 segment` (`019fd124-5ebb-79f3-bc8f-47c21efacf98`, archived) / 修復(resume): 1回
- モデル: Sol / 初回 effort xhigh / 修復 effort max
- lint: 緑 / test: `38 passed, 10 todo` (統合後も再確認)
- 変更: `packages/engine/src/segmenter/segment.ts`, `packages/engine/tests/segment.test.ts`
- 判断: Infinity 連結 atom は物理結合せず DP 上の切断不能 group として扱う。formula token は言語別にモジュールキャッシュ
- マージ: `feat/t1-segment` → `main` (`d1db630`)

## T2 terrain

- スレッド: `T2 terrain` (`019fd19c-7783-7d51-944c-1d9b327833f2`, archived) / 修復(resume): 1回
- モデル: Terra / 初回 effort high / 修復 effort xhigh
- lint: 緑 / test: `49 passed, 5 todo` (統合後も再確認)
- 変更: `packages/engine/src/terrain/terrain.ts`, `packages/engine/tests/terrain.test.ts`
- 判断: `lang` を明示して日英の長さ単位を分離。専門語判定は注入済み `FrequencyTable` と初期閾値 `3` を使用し、日本語否定の誤爆を抑制
- マージ: `feat/t2-terrain` → `main` (`3d13ba2`)

## T3 profile — HALT

- スレッド: `T3 profile` (`019fd23e-61e5-79a0-8fd2-39a60ae4cd60`, unarchived) / 修復(resume): 0回
- モデル: Terra / effort high
- 状態: `QUESTION:` により実装前停止。機能コード・テスト・コミットなし
- 理由: 現行 `ReadEvent.chunk_shown` は `chunkIndex`, `plannedMs`, `speed` のみで、更新対象の `Chunk.key`、`t0`、`ChunkFeatures` を一意に復元できない
- 選択肢: (A) `updateProfile` に `{ key, t0, features }` のセッションチャンク列を第3引数で渡す、(B) 同情報を `chunk_shown` に持たせる、(C) 別の既存マッピングを明示的に渡す
- 推奨: A。イベントログを肥大化させず、必要なセッション文脈を明示的かつ純粋に注入できる
- 保持: `feat/t3-profile` は未マージ、スレッドは未アーカイブ
- 再開判断: 人間が A を採用。新型は作らず、既存 `Chunk[]` と `TerrainPoint[]` を第3・第4引数で注入し、`ReadEvent` は変更しない
- 学習判断: `plannedMs` は打ち切り観測として、ノーブレーキでは下向きのみ、ブレーキでは上向きのみ EWMA を更新する。Terra + high のまま resume 1回目へ
- 監督ゲート: 初回実装 `7dea501` は lint/test/build 緑、範囲・依存・規約も合格したが、同一 index 再表示時に1 brake を全出現へ適用して複数段降格・SGD過大計上する時系列バグを検出
- 修復2回目: brake を直前の shown 出現へ結び付け、責任配分を shown の時系列で計算するよう Terra + xhigh で resume
- HALT: 同じスレッドへの修復2回目は Codex app の `agent loop died unexpectedly` によりターンを開始できなかった。設定付き再送も同じ内部エラー。`7dea501` は未マージ、スレッドは未アーカイブで保持

## T3 profile — 完了

- スレッド: `T3 profile` / 修復(resume): 2回
- モデル: Terra / effort high〜xhigh
- コミット: `7dea501` → `95ceecc`(時系列バグ修正) → `42b6bcf`(リーク修正)
- lint: 緑 / test: `63 tests` 全緑 / **todo: 0**
- 変更: `packages/engine/src/model/profile.ts`, `packages/engine/tests/model.test.ts`
- 判断:
  - `updateProfile(profile, events, chunks, terrain)`。`ReadEvent` は変更しない
    (t0 と features はモデルの出力でありイベントではないため)
  - `plannedMs` は打ち切り観測。ノーブレーキは上界(下げる方向のみ)、
    ブレーキは下界(上げる方向のみ)で非対称に EWMA を更新する
  - ブレーキの帰属と責任配分は chunkIndex ではなく**表示イベントの時間順(seq)**で行う。
    同じチャンクの複数回表示は独立した観測
  - SGD の予測確率は、その表示の EWMA を更新する**前**の値で計算する(目的変数リーク回避)
  - 1つの表示に対する複数回のブレーキでも降格は1段
- 運用上の問題: Codex app の `agent loop died unexpectedly` が頻発。
  長い日本語メッセージの投入時に集中。監督スレッドを2度失い、最終的に
  人間が手動でマージした。**リポジトリを状態にした設計により、
  スレッドを失っても作業は一切失われなかった。**

---

## engine 中核の完了

M1 の engine 3タスク(T1 segment / T2 terrain / T3 profile)が完了。
`packages/engine` の `it.todo` はゼロになり、63件すべてが実テスト。

次は T4(語彙頻度表)と T5(apps/web 足場)。両者は依存がなく並列可能。

## T5 web足場 — HALT

- スレッド: `T5 web足場` (`019fd636-95f6-7bf0-80a1-cf83aa1d5ba9`, unarchived) / 修復: 0回
- モデル: Terra / effort medium
- install: `pnpm 9.12.0 install` 成功
- 状態: 実装前停止。`.codex/out/T5.md` のみ、機能コード変更なし
- 理由: `toAtoms` は `packages/engine/src/segmenter/atoms.ts` に実装済みだが、
  `packages/engine/src/index.ts` から公開されていない。T5完了条件の
  `@crest/engine` import テストには engine 公開APIの変更が必要で、T5許可範囲外
- 必要な判断: T5に `packages/engine/src/index.ts` の1行export追加を許可するか、
  T1側の先行修復として公開APIを整えるか
- 保持: 分離ワークツリーとスレッドは未マージ・未アーカイブ

## T4 頻度表 — HALT

- スレッド: `T4 頻度表` (`019fd636-9250-7393-b11c-0cef8207cf9b`, unarchived) / 修復: 0回
- モデル: Luna / effort low
- 状態: 候補コードは分離ワークツリーに保持、未コミット・未マージ
- 変更候補: `tools/freq/generate.py`, `tools/freq/README.md`,
  `apps/web/src/frequency/table.ts`, `.codex/out/T4.md`
- install: worker環境の初回実行はACLで失敗。監督側の昇格再実行で
  `pnpm 9.12.0 install` 成功
- ゲート不合格: 日英テストなし。lint/test/build未検証
- ライセンス判断: wordfreq公式READMEはデータが CC BY-SA 4.0 とする一方、
  CSVへの変換は帰属・ライセンス情報を保持できないため不可と明記している。
  現候補の `word<TAB>zipf` + 別READMEで要件を満たすかは監督判断できない
- 必要な判断: wordfreq由来データの配布方式を続けるか、別の再配布可能ソースへ替えるか
- 保持: 分離ワークツリーとスレッドは未マージ・未アーカイブ

## T4/T5 HALT 判断の解決

- T4: wordfreq変換案を撤回。日英の静的種リストと端末内の読書語頻度を合成する
  2層 `FrequencyTable` へ仕様変更。hermitdave/FrequencyWords は実装前に
  LICENSE/READMEを読み、処理済みデータの再配布が明示許可される場合だけ採用する
- T5: `toAtoms` は内部実装のまま公開しない。完了条件を `@crest/engine` の公開
  `segment` importテストへ変更する
- 前提修復: apps/webが使用するengine公開APIを独立コミットで整理し、lint/test後に
  同じT4/T5スレッドをresumeする

## T4/T5 resume

- engine公開API: `9109eb0` (`fix: align engine public API`)。`toAtoms` は非公開を維持
- 公開値: `segment`, `buildTerrain`, `createScheduler`, `updateProfile`, `chunkKey`,
  `retention`, `T_MIN`, `T_PER_UNIT`, `STAIRCASE`
- 公開型: `FrequencyTable`, `Scheduler`, `SchedulerState`（既存 `types.ts` 公開は維持）
- 統合後検証: pnpm 9.12.0 / lint緑 / test 63件緑
- T4/T5の既存分離ワークツリーを `9109eb0` へfast-forwardし、同じスレッドでresume

## T5 web足場 — 完了

- スレッド: `T5 web足場` (`019fd636-95f6-7bf0-80a1-cf83aa1d5ba9`) / 修復: 0回
- モデル: Terra / effort medium
- 変更: `apps/web/**`, `pnpm-lock.yaml`
- 内容: Vite + React + TypeScript + Tailwind + Zustandの空PWA、manifest、
  Service Worker、engine Worker、公開 `segment` の英日APIテスト
- 監督ゲート: 範囲・依存・日英テスト・frequency非変更を確認。lint緑、
  testはengine 63件 + web 2件緑、build緑、Worker bundle生成を確認
- コミット: `ce708dc` / マージ: `feat/t5-web` → `main` (`1b22dfc`)

## T4 2層頻度表 — 修復1

- 初回候補はライセンス確認後に実装へ進んだが、実seedと日英テストがなく、
  lint/test/build未検証のためゲート不合格
- 監督指摘: engine `FrequencyTable.size` 欠落、生countの `log10` はZipf頻度でない、
  個人層の総token数がexport/importされない、READMEの公式URLが旧wordfreqのまま
- T5足場をT4ワークツリーへ反映し、Luna + mediumで同じスレッドをresume

## T4 2層頻度表 — HALT（修復2回）

- スレッド: `T4 頻度表` (`019fd636-9250-7393-b11c-0cef8207cf9b`) / 修復: 2回
- モデル: Luna / 初回 effort low、修復 effort medium
- ライセンス確認: `hermitdave/FrequencyWords` のREADME/LICENSEを実読。
  コードMIT、コンテンツCC BY-SA 4.0として再配布条件を `tools/freq/README.md` に記録
- 候補内容: 英語 `content/2018/en/en_50k.txt`、日本語
  `content/2016/ja/ja_50k.txt` から各5,000語のseedを生成。2層FrequencyTable、
  個人頻度のexport/import、英日・Latin混在日本語テストを追加
- 監督ゲート: `pnpm@9.12.0 install` 成功。engine 63件緑。webは7件中2件失敗
  - `record()` がLatin混在日本語のtokenを正規化せず保存し、20回後もlookup不能
  - unionへ直した `size` に対して、重複語を2件とする旧期待値が残存
- 結論: 修復上限2回に達したため未コミット・未マージでHALT。
  作業スレッドとworktreeを保持する

## T4 前提修復 — FrequencyTable.size削除

- ユーザー判断: engineで未使用の `FrequencyTable.size` は2層unionの定義を要求せず削除
- 変更: `packages/engine/src/terrain/terrain.ts`, `packages/engine/tests/terrain.test.ts`
- コミット: `d6cc52c` (`fix: remove unused frequency table size`)
- 監督ゲート: pnpm 9.12.0 / lint緑 / engine 63件 + web 2件緑

## T4 2層頻度表 — 完了（修復3）

- ユーザーが修復3を明示許可。スレッド: `T4 頻度表`
  (`019fd636-9250-7393-b11c-0cef8207cf9b`)
- モデル: Luna / effort high
- 正規化: `normalizeWord()` 1箇所にNFKC→小文字化を定義し、seed読込み、
  個人層の書込み・参照、import countsをすべて同じキー経路へ統一
- テスト: 英語、日本語、`PWAを使う` のLatin混在日本語をseed経路と
  蓄積経路の両方で検証。20回境界、Zipf合成、export/importも検証
- データ: hermitdave/FrequencyWordsの英日各50k総countを分母に、各上位5,000語を同梱
- 監督ゲート: pnpm 9.12.0 / install成功 / lint緑 /
  testはengine 63件 + web 7件緑 / build緑
- コミット: `4e53eb0` / マージ: `feat/t4-freq` → `main` (`5006949`)

## T6 reader loop — 完了

- スレッド: `T6 reader loop` (`019fd6e8-10e3-7ba3-b693-85987666a6e8`) / 修復: 1回
- モデル: Sol / 初回 effort high、修復 effort xhigh
- 変更: `apps/web/src/reader/{loop,renderer,input}.ts` と各テスト、
  `apps/web/src/shell/App.tsx`, `apps/web/src/styles.css`
- 構造: `loop.ts` はDOM・隠れた時計に非依存。`renderer.ts` が固定3 layer / 3 spanを
  再利用し、steady rAFはtransform/opacityのみ。`input.ts` はpointerdown即時応答
- 状態・操作: idle→calibrating→cruise⇄braked→held→finished、ReadEvent記録、
  350ms長押し、節頭再開、押下前速度×holdStep、再開後3チャンクwarmup、自動加速
- テスト: 英語、日本語、Latin混在日本語 `PWAを使う`、状態遷移、イベント順、
  span identity再利用、reduced-motion、pointer/keyboard入力
- 修復1: 初回候補の1 chunk=1 span、タップとhold減速の累積、warmup欠落を修正
- 監督ゲート: pnpm 9.12.0 / install成功 / lint緑 /
  testはengine 63件 + web 21件緑 / build緑
- ブラウザ: fresh originでdesktop・375px、3 span、ブレーキopacity、overflowなし、
  console warning/errorなしを確認。iPhone Safari実機60fpsは別途手動確認
- コミット: `1785540` / マージ: `feat/t6-reader` → `main` (`b1df19d`)

## T6b ホーム入力配線 + ライトモード — 完了(Claude 直接実装)

- 実装者: Claude(Codex を経由せず、リポジトリを直接編集)
- コミット: `68997b3`(main に直接、ブランチなし)
- 検証: /tmp 上のスクラッチコピーで `pnpm install / lint / test / build` を実行し
  全緑を確認してからマウント先の実リポジトリへコミット
  (このリポジトリの `.git` に Windows マウント越しの stale lock があり、
  直接そこで install するとファイルロックエラーになるため)
- 変更:
  - `apps/web/src/shell/App.tsx`: ホーム画面(テキストエリア+読むボタンのみ)と
    読書画面を状態で切り替え。Worker を初回マウントで1つだけ生成し使い回す
  - `apps/web/src/workers/engine.worker.ts`: 未使用だった scaffold を実装に置換。
    `segment` → `buildTerrain` を Worker 内で実行。FrequencyTable は
    postMessage で構造化複製できないため Worker 内で構築する
  - `apps/web/src/reader/toReaderChunks.ts`: Chunk[]/TerrainPoint[] を
    ReaderChunk[] へ変換する純関数。`startsClause` は `rightBreakCost` から導出
  - `apps/web/src/workers/requestPreparedChunks.ts`: postMessage を Promise に
    包む。具体的な DOM Worker ではなく MessagePort インターフェースを受け取り、
    フェイクオブジェクトでテスト可能にした
  - `apps/web/src/shell/theme.ts`: ライト/ダークの決定・切り替え・適用。
    3色制約を両テーマで維持。既定はダーク、選択は localStorage に保存
  - `apps/web/src/shell/detectLang.ts`: かな/漢字の有無による簡易言語判定
  - `apps/web/src/profile/defaultProfile.ts`: 初回セッション用の既定
    UserProfile(weights は根拠なく中立の 1.0、要判断として明記)
- 見つけて直した実装中のバグ: 読書画面の「戻る」ボタンがジェスチャー面
  (画面全体)の内側にあり、pointerdown がリーダーのブレーキ判定へ
  バブリングしていた。`stopPropagation` で対処
- 意図的に先送りしたこと: UserProfile と個人頻度カウントの永続化
  (localStorage/idb-keyval への保存)。仕様書には元々「永続化は別タスク」と
  明記していた
- 依存パッケージの追加なし(package.json / pnpm-lock.yaml 差分なし)
- 副作用: `.git` 内に stale lock ファイルが複数残った(mv では退避できるが
  rm では削除できないマウント越しの制約による)。git 操作自体には影響しないが、
  Windows 側で `Remove-Item .git\index.lock -Force` 等での掃除を推奨

## T6c 表示バグ修正 / T7 学習ループ + 読了地形 — Claude 直接実装

- コミット: `d3c7d20`(表示)、`4c647f4`(学習ループ + 読了画面)
- 実装者: Claude(Codex app が不安定なため直接編集・検証・コミット)

### T6c で直したこと

- 3層の縦間隔が固定 rem(3.75/5rem)なのに、フォントは
  `clamp(1.7rem, 5vw, 4rem)` で伸びる設計だった。広い画面では行の高さ
  (4rem × 1.25 = 5rem)が間隔を超え、層どうしが重なっていた。
  スペース長押しで held 状態になると前後の不透明度が 0.55 に上がるため、
  重なりが一気に露見した(ユーザー報告「スペース押すとぶっ壊れる」)
- 対処: 間隔を `calc(var(--chunk-size) * N)` にしてフォントサイズ比例に。
  チャンクは `white-space: nowrap` で常に1行(2行は可読性が落ちるうえ
  層の重なりも増やす)。溢れる場合の正しい対処は engine 側の
  `MAX_LEN_MULTIPLIER` を下げること
- ホームに 自動/日本語/English の明示選択を追加

### T7 の要点

**問題の本質**: engine は分割・地形・学習をすべて実装済みだったが、
アプリは `updateProfile` を一度も呼んでおらず、毎セッション
`createDefaultProfile` で白紙から始めていた。つまり「使用者もアプリも
学習する」という中心的な主張が、動いているアプリでは成立していなかった。
部品は揃っているのに輪がつながっていない状態だった。

- `profile/storage.ts`: localStorage への保存と読み出し。キャストではなく
  フィールドごとに検証し、壊れていれば既定値へ落ちる。stats は
  最終遭遇の新しい順に 5000 件で足切り
- `frequency/storage.ts`: 個人の語彙カウントを永続化。これで2層頻度表が
  セッションをまたいで育つ
- `engine.worker.ts`: `chunks` と `terrain` も返すよう変更
  (`updateProfile` は key と features を要求するが `ReaderChunk` は
  それを落とすため)。**頻度表への記録は地形の計算より後に行う**——
  先に記録すると、いま読む文章の語がその場で既知になり、
  その文章自身の未知語コストが下がる。T3 で直した目的変数リークと同型
- `loop.ts`: `onFinish` コールバックを追加。読み切りでも中断でも
  学習は一度だけ(`learned` フラグ)
- `ResultScreen` + `terrainPath.ts`: 平滑化した地形の稜線に、実際に
  ブレーキを踏んだ位置を重ねる。予測と実測が一致していれば地形モデルが
  当たっているという、このプロダクト唯一の視覚的証明

- 検証: lint 緑、engine 63 + web 68 = 131 tests 緑、build 緑

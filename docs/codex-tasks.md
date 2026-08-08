# タスク一覧(Codex 用)

上から順に着手する。**1 PR = 1 タスク。** 各タスクの「完了の定義」を満たすまで PR を出さない。

共通の前提は `AGENTS.md` を読むこと。すべてのタスクで `pnpm lint` と `pnpm test` が
両方緑であることが完了の条件。

---

## T1. `segment` — 境界コスト DP によるチャンク化

**仕様**: `docs/design-spec.md` §2.2 パス3
**触るファイル**: `packages/engine/src/segmenter/segment.ts`, `packages/engine/tests/segment.test.ts`
**触らないファイル**: `atoms.ts`, `cost.ts`(完成済み)

原子単位列に対し、次のコストを最小化する分割を DP で求める。

```
cost = Σ_chunks [ λlen·(len − target)² + λboundary·breakCost(右端) − λformula·formulaBonus ]
```

- `target` は `profile.targetChunkLen`。日本語は文字数、英語は語数で数える
- `breakCost === Infinity` の位置では**絶対に切らない**
- 定型表現(`in order to` など)がチャンク内に完全に含まれる場合 `formulaBonus` を与える。
  定型表現の辞書は `segment.ts` 内に最小限のリスト(英日各30件程度)を定義してよい
- `profile.stats` で `state === "automatized"` の隣接チャンクは結合を試みる
- 計算量は O(n × maxLen)。`maxLen` は `targetChunkLen * 2.5` 程度で打ち切る
- 出力の `Chunk.key` は `model/profile.ts` の `chunkKey()` を使う
- `Chunk.rightBreakCost` はそのチャンクの最後の atom の `breakCost`

**完了の定義**: `tests/segment.test.ts` の5つの `it.todo` がすべて実テストになり、
エッジケース(空文字列、1 atom のみ、全境界が Infinity)を追加した上で緑。

---

## T2. `buildTerrain` — 地形の生成

**仕様**: `docs/design-spec.md` §3.2
**触るファイル**: `packages/engine/src/terrain/terrain.ts`, `packages/engine/tests/terrain.test.ts`
**前提**: T1 完了

```
T0(c) = T_MIN + T_PER_UNIT·len(c) · (1 + Σk wk·fk(c))
```

特徴量 `fk` はすべて 0..1 に正規化する。

| 特徴 | 計算 |
|---|---|
| `lexical` | チャンク内の内容語の**最小** Zipf を `freq.zipf()` で引き、`(7 - zipf) / 7` 程度で正規化。表外語は 1.0 |
| `syntactic` | 節の深さ(未解決の従属マーカー数)、節末フラグ、内容語密度の合成 |
| `surprisal` | 隣接 atom ペアの結合の弱さ。バイグラム表がないため、当面は「内容語が連続する数」で近似してよい(TODO コメントを残すこと) |
| `information` | 数値・単位・否定語(not / 〜ない)・逆接(however / だが)・記号を含むか |
| `discourse` | 固有名詞・専門語の**文書内初出**フラグ。判定には呼び出し側から見た出現履歴が要るため、`buildTerrain` はチャンク列全体を受け取る前提で内部的に初出を判定する |

- `profile.stats[key].state === "automatized"` のチャンクは `T0` を割り引く。**ただし `T_MIN` を下回らない**
- `hasUnknownWord` は `freq.zipf()` が `undefined` を返す内容語を含む場合に `true`

**`FrequencyTable` は引数で注入される。engine に頻度データを同梱しないこと。**
テストではモックの `FrequencyTable` を作る。

**完了の定義**: `tests/terrain.test.ts` の5つの `it.todo` が実テストになり緑。
特に「automatized でも `T_MIN` を下回らない」を必ず検証すること。

---

## T3. `updateProfile` — 個人モデルの学習

**仕様**: `docs/design-spec.md` §4.1
**触るファイル**: `packages/engine/src/model/profile.ts`, `packages/engine/tests/model.test.ts`
**前提**: T2 完了

層1(自動化ラダー)と層2(特徴量重みの学習)を実装する。

- `ChunkStat.ewmaTime` を `EWMA_ALPHA` で更新
- 昇格: `n >= PROMOTE_MIN_N` かつ 直近 `PROMOTE_CLEAN_RUN` 回ノーブレーキ かつ
  `ewmaTime < T0 * 0.7` → `automatized`
- ブレーキで1段降格(`automatized` → `stable` → `seen`)
- **ブレーキの責任配分**: ブレーキ1件の負例クレジットを `BLAME_DECAY`(現在1.0、
  1つ前0.5、2つ前0.25)で過去のチャンクへ配分する。人間の反応遅延を吸収するため、
  これを入れないとモデルが系統的に1〜2チャンクずれる。**必ずテストで検証すること**
- 層2: `P(brake) = σ(η·(v·T_needed/T_given − 1))` のロジスティック回帰で
  `FeatureWeights` を SGD 更新
- **入力の `profile` を破壊しない**(純関数。新しいオブジェクトを返す)

**完了の定義**: `tests/model.test.ts` の5つの `it.todo` が実テストになり緑。
責任配分と非破壊性のテストは必須。

---

## T4. 2層の語彙頻度表

**触るファイル**: `tools/freq/`、`apps/web/src/frequency/`
**前提**: T2 完了(`FrequencyTable` インターフェースが確定してから)

apps/web 側に `FrequencyTable` の実装を2層で作る。

1. **種リスト**: 日英それぞれ上位数千語の静的リスト。コールドスタート用
2. **蓄積層**: ユーザーが読んだ文章の語頻度を端末に蓄積し、種リストに上書きする。
   十分な出現数(初期値20回以上)がある語は蓄積側の値を優先する

- `zipf()` は両層を合成して返す。engine 側のインターフェースは変更しない
- 蓄積層のデータは他の個人モデルと同じくエクスポート/インポート対象に含める
- 種リストの候補は `hermitdave/FrequencyWords` (`ja_50k` / `en_50k`)
- **採用前に LICENSE と README を実際に読み、処理済みデータの再配布が
  明示的に許可されているか確認すること。** 曖昧なら実装せずHALTして報告する
- 確認結果は `tools/freq/README.md` に出典とライセンスを明記して記録する
- 日英両方をテストし、Latin文字が混在する日本語も含める(AGENTS.md 規約9)

---

## T5. `apps/web` の足場

**仕様**: `docs/design-spec.md` §5.1
**前提**: T1 完了(engine のインターフェースが動く状態)

Vite + React + TypeScript + Tailwind の PWA。

```
apps/web/src/
├─ shell/      React。ホーム/リザルト。状態は Zustand
├─ reader/     React の外。命令的コア(loop / renderer / input / terrain)
└─ workers/    engine.worker.ts(分割・地形計算)
```

この PR では **画面は空でよい**。ビルドが通り、`@crest/engine` を import して
`segment` が呼べることをテストで確認するところまで。PWA manifest と
Service Worker(オフライン)もこの PR に含める。

**完了の定義**: `pnpm build` が通り、`apps/web` の最小テストが緑。

---

## T6. 読書ループ(M2 の中心)

**仕様**: `docs/design-spec.md` §5.2, §5.3
**前提**: T5 完了

3層表示、タップブレーキ、長押し停止、自動加速。状態機械は
`idle → calibrating → cruise ⇄ braked → held → finished`。

- rAF 駆動。`transform` と `opacity` のみ
- `pointerdown` で即応答
- チャンク span はオブジェクトプールで再利用
- すべての状態変化を `ReadEvent` として記録

**この PR は手触りの完成を求めない。** 動作するループと入力応答までで一度出す。
手触りの調整は実機を見ながら別途行う。

---

## T6b. ホーム画面の入力配線とライトモード

**仕様**: `docs/design-spec.md` §5.1(shell構成)、§7.2(色は3つまで、ライトモードは用意)
**前提**: T6 完了
**触るファイル**: `apps/web/src/shell/` 配下、`apps/web/src/reader/loop.ts` の呼び出し側、
`apps/web/src/styles.css`。`packages/engine` には触らない。

### 1. ホーム画面からの実文章配線

現在 `App.tsx` は `DEMO_CHUNKS` という固定配列を直接 `createReaderLoop` に渡している。
これをやめ、実際の流れにする。

- ホーム画面: テキストエリア + 「読む」ボタン。仕様通り、それ以外は置かない
- 「読む」を押したら `apps/web/src/workers/engine.worker.ts` 経由で
  `segment()` → `buildTerrain()` を呼び、結果を `ReaderChunk[]` に変換して
  `createReaderLoop` に渡す。**Worker は既に scaffold されているが未使用のまま
  放置されている。ここで実際に使うこと**
- `lang` はテキストエリアの内容から自動判定してよい(かな/カナ/漢字の含有率など、
  簡易でよい)。誤判定時に手動で切り替えられる最小限の手段があるとなお良い
- 個人モデル(`UserProfile`)は当面デフォルト値で構わない(永続化は別タスク)
- `DEMO_CHUNKS` はテスト用フィクスチャとして残してよいが、アプリの通常経路からは外す

### 2. ライトモード

- CSS カスタムプロパティでダーク/ライトの2テーマを定義し、
  `prefers-color-scheme` を初期値に、明示的なトグルで上書きできるようにする
- **色は3つまでの制約はライトモードでも守ること**(背景・本文・アクセント1色)。
  ダークとライトでそれぞれ独立した3色セットを定義してよいが、
  4色目を足さない
- 既定はダーク(仕様§7.2「ライトモードは用意するがダークが正」)
- トグルはホーム画面の隅に小さく。読書画面の主要な操作(1ボタン)を邪魔しないこと

### テスト

- テキスト入力から `ReaderChunk[]` が生成されること(日本語・英語それぞれ)
- 空入力や短すぎる入力を弾く、または最小限のガードがあること
- テーマ切り替えでCSS変数が入れ替わること(DOM操作のユニットテストで可)

**完了の定義**: `pnpm lint` と `pnpm test` が両方緑。実機での見た目確認は
このPRの範囲外(次の手触り調整フェーズで行う)。

---

## 以降(概要のみ。着手前に仕様を再読すること)

- **T7** 地形の描画(読書中ストリップ → リザルト → 読前マップ)
- **T8** リザルト画面(地形全景 + ブレーキ痕 + ゴースト)
- **T9** 図鑑とクリアチェッカー
- **T10** URL 取り込みのエッジ関数(`docs/release-plan.md` B1)

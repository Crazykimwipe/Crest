T3 の `QUESTION:` に対する人間の判断です。A を採用します。
同じ `T3 profile` / `feat/t3-profile` で、Terra + effort high のまま実装を再開してください。

## 確定した公開署名

```ts
updateProfile(
  profile: UserProfile,
  events: readonly ReadEvent[],
  chunks: readonly Chunk[],
  terrain: readonly TerrainPoint[],
): UserProfile
```

- 新しいタプル型やセッションチャンク型を作らない
- `Chunk` が既に持つ `key` と、`TerrainPoint` が既に持つ `t0` / `features` を使う
- `chunks` と `terrain` は `chunkIndex` で整列済みとして扱う
- `ReadEvent` は変更しない。`t0` と `features` はモデル出力であり、イベントログへ混ぜない
- `types.ts`、`index.ts`、scheduler は変更しない

## 打ち切りデータとしての EWMA（重要）

`plannedMs` を通常の観測値として無条件に EWMA へ入れてはいけません。

- ブレーキされなかったチャンク: 必要時間は `plannedMs` 以下という上界観測。
  `ewmaTime` は下げる方向にのみ更新する
- ブレーキされたチャンク: 必要時間は `plannedMs` より大きいという下界観測。
  `ewmaTime` は上げる方向にのみ更新する

この非対称性を実装し、通常の対称平均にしない理由を `profile.ts` の実装コメントに残してください。
速度が上がるほど `plannedMs` が短くなるため、両者を同じ平均へ入れると
「速く見せたから簡単だった」と誤学習する自己強化ループになるためです。
上界/下界しか観測できない点を尊重した最小の更新則を選び、テストでは少なくとも
「ノーブレーキで EWMA が上がらない」「ブレーキで EWMA が下がらない」を直接検証してください。

## 必須テスト

- `BLAME_DECAY` の責任配分が現在 `1.0`、1つ前 `0.5`、2つ前 `0.25`
- `updateProfile` が入力 `profile` とネストしたオブジェクトを破壊しない純関数
- 日本語と英語の両方のチャンクキー（日本語は Latin 混在例も含める）
- `chunks` / `terrain` を `chunkIndex` で対応付ける
- 上記の非対称 EWMA
- 元の5つの `it.todo` をすべて実テスト化し、エッジケースを2つ以上追加

## 変更範囲

- packages/engine/src/model/profile.ts
- packages/engine/tests/model.test.ts

報告ファイル `.codex/out/T3.md` だけは例外です。これ以外は変更しないでください。
依存追加、定数値変更、テスト緩和、他タスク、main へのマージは禁止です。
Windows では pnpm 9.12.0 を PATH 先頭へ固定し、`pnpm lint` と `pnpm test` を通してください。
変更した2ファイルだけを conventional commit でコミットしてください。

完了報告には、変更ファイル、pnpm version、lint/test 件数、非対称 EWMA の更新則、
BLAME_DECAY / 非破壊性 / 日英テストの検証方法、未解決事項を含めてください。
新たな設計判断が必要なら、実装せず `QUESTION:` で停止してください。

# FrequencyWords seed import

`generate.py` converts a processed `en_50k.txt` (2018) or `ja_50k.txt` (2016) file from
[`hermitdave/FrequencyWords`](https://github.com/hermitdave/FrequencyWords) into
the first 5,000 TypeScript seed entries.

The upstream README states that code is MIT and content is CC BY-SA 4.0; the
content license permits redistribution with attribution and ShareAlike. Keep
the upstream copyright/license notice with shipped seeds.

Example:

```sh
python tools/freq/generate.py en_50k.txt apps/web/src/frequency/en-seed.ts
```

The generated module exports `SEED_TOTAL` (the all-50k denominator) and the
first 5,000 `[word, count]` entries. Use both when constructing the table.

Pinned sources: commit `525f9b560de45753a5ea01069454e72e9aa541c6`,
`content/2018/en/en_50k.txt` and `content/2016/ja/ja_50k.txt`.

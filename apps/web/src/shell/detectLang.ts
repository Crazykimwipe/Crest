/** かな・漢字が1文字でも含まれれば日本語とみなす簡易判定。design-spec §5.1 参照。 */
export function detectLang(text: string): "ja" | "en" {
  return /[぀-ヿ㐀-鿿]/u.test(text) ? "ja" : "en";
}

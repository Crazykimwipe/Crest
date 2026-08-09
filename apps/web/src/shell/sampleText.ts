export type SampleLanguageChoice = "auto" | "ja" | "en";

export interface SampleText {
  lang: "ja" | "en";
  text: string;
}

export const SAMPLE_TEXTS: Readonly<Record<"ja" | "en", string>> = {
  ja: [
    "朝の電車で短い記事を開くと、最初の数行はゆっくり意味を確かめながら読む。",
    "話の流れが見えてくると、よく知っている言葉は自然にひとまとまりになり、視線は少しずつ先へ進む。",
    "難しい説明や新しい名前が現れた場所では、急がずに立ち止まってよい。",
    "PWAを使う読書でも、大切なのは速さを競うことではなく、理解できる手前の心地よい速度を見つけることだ。",
    "Crestは文章を意味のまとまりで送り、あなたが押した瞬間から次の読み方を学んでいく。",
    "同じ操作を重ねるほど、初めて読む文章にも自分らしいリズムが生まれる。",
  ].join(""),
  en: [
    "A quiet reading rhythm does not begin with a race. ",
    "At first, the mind moves carefully through each idea and checks how the details connect. ",
    "Familiar language soon gathers into larger meaningful groups, so attention can travel forward without losing the argument. ",
    "When a difficult term or a surprising turn appears, pausing is useful information rather than failure. ",
    "Crest presents one group at a time and learns from those moments. ",
    "With every session, the pace can become calmer, clearer, and more personal. ",
    "The goal is steady understanding that still leaves room for curiosity.",
  ].join(""),
};

export function sampleTextFor(choice: SampleLanguageChoice): SampleText {
  const lang = choice === "en" ? "en" : "ja";
  return { lang, text: SAMPLE_TEXTS[lang] };
}

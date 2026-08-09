export type SampleLanguageChoice = "auto" | "ja" | "en";

export interface SampleText {
  lang: "ja" | "en";
  text: string;
}

export const SAMPLE_TEXTS: Readonly<Record<"ja" | "en", string>> = {
  ja: [
    "駅前に広場がある。",
    "人が通る。",
    "足は止まらない。",
    "ベンチは空だ。",
    "春、市の調査チームは広場を作り直す前に、人がどこで足を止めるのかを観察した。",
    "担当者は案内板のUIを見直すことより、まず現地で起きていることを知りたいと考えた。",
    "大がかりな調査票は使わず、朝と昼と夕方に十五分ずつ、同じ場所に立った。",
    "観察の日には、一つの問いを胸に置く。",
    "ノートには、時刻、場所、立ち止まった理由の三つだけ書く。",
    "一週間たつと、数字だけでは見えなかった小さな規則が浮かび上がった。",
    "午前は日なたの縁石に買い物帰りの人が座り、昼は木陰に配達員が集まった。",
    "夕方には子どもが噴水の跡を走り、その保護者は立ったまま話をしていた。",
    "空いていたベンチに問題があるのではなく、置かれた向きと場所が暮らしに合っていなかったのだ。",
    "チームは新しい設備を増やさず、二つのベンチを木陰へ移し、残りを向かい合わせにした。",
    "翌月、広場を横切るだけだった人の一部が、数分だけ腰を下ろすようになった。",
    "向かい合ったベンチでは短い会話が生まれ、子どもを見守る大人にも居場所ができた。",
    "変化は劇的ではないが、誰も使わない空間だった頃とは、時間の流れ方が違って見える。",
    "よい場所をつくる手がかりは、遠くの理想像より、目の前の小さな行動に隠れている。",
  ].join(""),
  en: [
    "For years, the small square beside the station served only as a shortcut. ",
    "Its fountain had stopped running, and four benches faced the road, usually empty. ",
    "Before rebuilding the square, a city research team decided to watch how people already used it. ",
    "They avoided a long survey and returned at the same three times each day. ",
    "During every fifteen-minute visit, one observer followed a single question: where did people choose to stop? ",
    "The notebook recorded only the time, the place, and the apparent reason for pausing. ",
    "After one week, small patterns emerged that a simple head count would have missed. ",
    "In the morning, shoppers sat on a sunny curb while checking their bags. ",
    "At noon, delivery riders gathered beneath the only broad tree. ",
    "In the evening, children ran around the dry fountain while their parents stood nearby and talked. ",
    "The empty benches were not evidence that nobody wanted to rest. ",
    "Their position and direction simply did not match the life of the square. ",
    "Instead of buying more equipment, the team moved two benches into the shade and turned the others toward each other. ",
    "They repainted a faded boundary and added a surface that would stay safer after rain. ",
    "A month later, some commuters who once crossed the square without looking around began to sit for a few minutes. ",
    "Brief conversations appeared between facing benches, and adults watching children finally had a comfortable place to wait. ",
    "The change was not dramatic, but the square no longer felt like unused space. ",
    "Its new rhythm came from noticing ordinary behavior before choosing what to build.",
  ].join(""),
};

export function sampleTextFor(choice: SampleLanguageChoice): SampleText {
  const lang = choice === "en" ? "en" : "ja";
  return { lang, text: SAMPLE_TEXTS[lang] };
}

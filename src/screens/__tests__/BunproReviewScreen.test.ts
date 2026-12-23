import { parseFuriganaRuns } from "../../utils/bunpro-furigana";

describe("parseFuriganaRuns", () => {
  it("keeps particles and punctuation out of ruby bases", () => {
    expect(parseFuriganaRuns("灰皿（はいざら）を使う（つか）、誰（だれ）ですか。")).toEqual([
      { kind: "ruby", base: "灰皿", reading: "はいざら" },
      { kind: "text", text: "を" },
      { kind: "ruby", base: "使", reading: "つか" },
      { kind: "text", text: "う、" },
      { kind: "ruby", base: "誰", reading: "だれ" },
      { kind: "text", text: "ですか。" },
    ]);
  });

  it("keeps kana prefixes and suffixes when the reading includes them", () => {
    expect(parseFuriganaRuns("お金（おかね）を使う（つかう）")).toEqual([
      { kind: "ruby", base: "お金", reading: "おかね" },
      { kind: "text", text: "を" },
      { kind: "ruby", base: "使う", reading: "つかう" },
    ]);
  });

  it("keeps a particle separate when the following kanji reading starts with the same kana", () => {
    expect(parseFuriganaRuns("明日(あした)は早(はや)く起(お)き")).toEqual([
      { kind: "ruby", base: "明日", reading: "あした" },
      { kind: "text", text: "は" },
      { kind: "ruby", base: "早", reading: "はや" },
      { kind: "text", text: "く" },
      { kind: "ruby", base: "起", reading: "お" },
      { kind: "text", text: "き" },
    ]);
  });
});

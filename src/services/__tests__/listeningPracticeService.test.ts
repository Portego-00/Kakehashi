import { matchListeningSentence } from "../listeningPracticeService";

jest.mock("../immersionKitService", () => ({}));
jest.mock("../../utils/api", () => ({}));
jest.mock("../../utils/cache", () => ({}));
jest.mock("../../utils/extraStudySubjectLists", () => ({}));

it("requires a real target before accepting a listening clip", () => {
  expect(matchListeningSentence("九月です。", "〜月")).toBe("九＿＿＿です。");
  expect(matchListeningSentence("学校に行った。", "学校")).toBe("＿＿＿に行った。");
  expect(matchListeningSentence("もう食べました。", "食べる")).toBe("もう＿＿＿。");
  expect(matchListeningSentence("こんにちは。", "学校")).toBeNull();
});

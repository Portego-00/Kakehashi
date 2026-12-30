import AsyncStorage from "@react-native-async-storage/async-storage";
import fetchMock from "jest-fetch-mock";
import { getCachedOrDownloadVocabularyAudioUri } from "../../../services/offlineVocabularyAudioService";
import { resolveJlptRecording } from "../listening-recordings";

jest.mock("../../../services/offlineVocabularyAudioService", () => ({
  getCachedOrDownloadVocabularyAudioUri: jest.fn(async () => "file:///audio.mp3"),
}));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: jest.fn(async (_algorithm, script) => script === "一、はい。二、いいえ。" ? "a".repeat(64) : "b".repeat(64)),
}));

const prompt = "一、はい。二、いいえ。";
const entry = { ["a".repeat(64)]: "f".repeat(64) };
beforeEach(() => {
  const cache = new Map<string, string>();
  jest.mocked(AsyncStorage.getItem).mockImplementation(async key => cache.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => { cache.set(key, value); });
  fetchMock.resetMocks();
  jest.clearAllMocks();
});

it("resolves only the exact spoken option order and reuses the index", async () => {
  fetchMock.mockResponseOnce(JSON.stringify(entry));
  expect(await resolveJlptRecording(prompt)).toBe("file:///audio.mp3");
  expect(getCachedOrDownloadVocabularyAudioUri).toHaveBeenCalledWith(0, {
    url: expect.stringContaining("/jlpt-listening-audio/v1/" + "f".repeat(64) + "-elevenlabs.io.mp3"),
  });
  expect(await resolveJlptRecording("一、いいえ。二、はい。")).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(getCachedOrDownloadVocabularyAudioUri).toHaveBeenCalledTimes(1);
});

it("uses cached recordings offline even when the daily refresh fails", async () => {
  await AsyncStorage.setItem("jlpt-recordings-v1", JSON.stringify({ fetchedAt: 0, clips: entry }));
  fetchMock.mockRejectOnce(new Error("offline"));
  expect(await resolveJlptRecording(prompt)).toBe("file:///audio.mp3");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("skips a missing index or an invalid clip path", async () => {
  fetchMock.mockResponseOnce("not found", { status: 404 });
  expect(await resolveJlptRecording(prompt)).toBeNull();
  fetchMock.mockResponseOnce(JSON.stringify({ ["a".repeat(64)]: "../unexpected" }));
  expect(await resolveJlptRecording(prompt)).toBeNull();
  expect(getCachedOrDownloadVocabularyAudioUri).not.toHaveBeenCalled();
});

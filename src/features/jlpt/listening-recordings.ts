import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { getCachedOrDownloadVocabularyAudioUri } from "../../services/offlineVocabularyAudioService";

const origin = "https://zcvoxqcvobgvcwcrqytz.supabase.co/storage/v1/object/public/jlpt-listening-audio/v1";
const cacheKey = "jlpt-recordings-v1";
const refreshInterval = 24 * 60 * 60 * 1000;
const hash = /^[a-f0-9]{64}$/;

type Index = { fetchedAt: number; clips: Record<string, string> };
let refreshing: Promise<Index | null> | undefined;

async function fetchIndex(): Promise<Index | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2000);
  try {
    const response = await fetch(`${origin}/index.json`, { signal: controller.signal });
    if (!response.ok) return null;
    const clips = await response.json();
    if (!clips || typeof clips !== "object" || Array.isArray(clips)) return null;
    const index = { fetchedAt: Date.now(), clips };
    await AsyncStorage.setItem(cacheKey, JSON.stringify(index)).catch(() => {});
    return index;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function loadIndex(): Promise<Index | null> {
  let cached: Index | null = null;
  try {
    const raw = await AsyncStorage.getItem(cacheKey);
    if (raw) cached = JSON.parse(raw);
  } catch {
    // A missing or unreadable cache should never block listening.
  }
  if (cached?.clips && Date.now() - cached.fetchedAt < refreshInterval) return cached;
  refreshing ??= fetchIndex().finally(() => { refreshing = undefined; });
  // Use last known recordings offline while the next batch is being checked.
  return cached?.clips ? cached : refreshing;
}

/** Match the entire spoken prompt, including the order of audio-only choices.
 * The index contains hashes only. No quiz text or learner data is sent. */
export async function resolveJlptRecording(script: string): Promise<string | null> {
  const [index, key] = await Promise.all([
    loadIndex(),
    Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, script),
  ]);
  const clip = index?.clips[key];
  if (typeof clip !== "string" || !hash.test(clip)) return null;
  const url = `${origin}/${clip}-elevenlabs.io.mp3`;
  // The cache keys files by subject and URL. Zero is reserved for non-WK clips.
  return getCachedOrDownloadVocabularyAudioUri(0, { url });
}

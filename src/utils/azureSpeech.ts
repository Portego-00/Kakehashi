import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from '@/src/utils/expoAvCompat';
import { Buffer } from 'buffer';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import AudioSessionManager from '../modules/AudioSessionManager';
import { nativeJapaneseSpeechLanguage, prepareNativeSpeech } from './prepareNativeSpeech';
import {
  azureSpeechKeyService,
  type AzureSpeechActiveKey,
} from '../services/azureSpeechKeyService';

const AZURE_DEFAULTS = {
  region: 'eastus',
  defaultVoice: 'ja-JP-NanamiNeural',
};

class AzureSpeechHttpError extends Error {
  readonly status: number;
  readonly statusText: string;
  readonly body: string;

  constructor(
    message: string,
    status: number,
    statusText: string,
    body: string,
    readonly tokenRejected = false,
  ) {
    super(message);
    this.name = 'AzureSpeechHttpError';
    this.status = status;
    this.statusText = statusText;
    this.body = body;
  }
}

function createAbortError(): Error {
  const error = new Error('Speech playback was cancelled.');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}

export interface AzureVoice {
  name: string;
  displayName: string;
  localName: string;
  shortName: string;
  gender: string;
  locale: string;
  styleList?: string[];
}

export interface AzureConfig {
  subscriptionKey: string;
  region: string;
  selectedVoice: string;
  activeKeyId?: string;
  keyVersion?: number;
}

export interface AzureSpeechOptions {
  speedMultiplier?: number;
  sentencePauseMs?: number;
  systemVoice?: string;
  resolveRecording?: () => Promise<string | null>;
  onRecordingStart?: () => void;
}

function sentenceParts(text: string, options?: AzureSpeechOptions) {
  const ms = options?.sentencePauseMs ?? 0;
  const pause = Number.isFinite(ms) ? Math.min(3000, Math.max(0, Math.round(ms))) : 0;
  const parts = pause ? text.match(/[^。！？!?]*[。！？!?]+[」』）”]*|[^。！？!?]+$/gu)?.map(s => s.trim()).filter(Boolean) : null;
  return { pause, parts: parts?.length ? parts : [text] };
}

function waitForPause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(createAbortError());
    const cancel = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

// High-quality Japanese Neural voices from Azure
export const JAPANESE_VOICES: AzureVoice[] = [
  {
    name: 'Microsoft Server Speech Text to Speech Voice (ja-JP, NanamiNeural)',
    displayName: 'Nanami (Female)',
    localName: 'ななみ',
    shortName: 'ja-JP-NanamiNeural',
    gender: 'Female',
    locale: 'ja-JP',
    styleList: ['general'],
  },
  {
    name: 'Microsoft Server Speech Text to Speech Voice (ja-JP, KeitaNeural)',
    displayName: 'Keita (Male)',
    localName: 'けいた',
    shortName: 'ja-JP-KeitaNeural',
    gender: 'Male',
    locale: 'ja-JP',
    styleList: ['general'],
  },
  {
    name: 'Microsoft Server Speech Text to Speech Voice (ja-JP, AoiNeural)',
    displayName: 'Aoi (Female)',
    localName: 'あおい',
    shortName: 'ja-JP-AoiNeural',
    gender: 'Female',
    locale: 'ja-JP',
    styleList: ['general'],
  },
  {
    name: 'Microsoft Server Speech Text to Speech Voice (ja-JP, DaichiNeural)',
    displayName: 'Daichi (Male)',
    localName: 'だいち',
    shortName: 'ja-JP-DaichiNeural',
    gender: 'Male',
    locale: 'ja-JP',
    styleList: ['general'],
  },
  {
    name: 'Microsoft Server Speech Text to Speech Voice (ja-JP, MayuNeural)',
    displayName: 'Mayu (Female)',
    localName: 'まゆ',
    shortName: 'ja-JP-MayuNeural',
    gender: 'Female',
    locale: 'ja-JP',
    styleList: ['general'],
  },
  {
    name: 'Microsoft Server Speech Text to Speech Voice (ja-JP, NaokiNeural)',
    displayName: 'Naoki (Male)',
    localName: 'なおき',
    shortName: 'ja-JP-NaokiNeural',
    gender: 'Male',
    locale: 'ja-JP',
    styleList: ['general'],
  },
  {
    name: 'Microsoft Server Speech Text to Speech Voice (ja-JP, ShioriNeural)',
    displayName: 'Shiori (Female)',
    localName: 'しおり',
    shortName: 'ja-JP-ShioriNeural',
    gender: 'Female',
    locale: 'ja-JP',
    styleList: ['general'],
  },
];

export class AzureSpeechService {
  private config: AzureConfig;
  private currentSound: any = null;
  private isSpeaking = false;
  private hasLoadedSelectedVoice = false;
  private selectedVoiceLoadPromise: Promise<void> | null = null;
  private playbackGeneration = 0;
  private activeSynthesisController: AbortController | null = null;

  constructor() {
    this.config = {
      subscriptionKey: '',
      region: AZURE_DEFAULTS.region,
      selectedVoice: AZURE_DEFAULTS.defaultVoice,
    };

    // Load selected voice eagerly for existing UI behavior.
    void this.loadSelectedVoice();
  }

  async initialize(): Promise<void> {
    await this.loadSpeechConfig();
  }

  private async loadSpeechConfig(): Promise<AzureSpeechActiveKey> {
    // The key service owns the cache and refreshes it in the background.
    // Snapshot one key per attempt so token and synthesis always use the same region.
    const [key] = await Promise.all([
      azureSpeechKeyService.getActiveKey(),
      this.loadSelectedVoice(),
    ]);
    this.applyActiveKey(key);
    return key;
  }

  async loadSelectedVoice(): Promise<void> {
    if (this.hasLoadedSelectedVoice) {
      return;
    }

    if (this.selectedVoiceLoadPromise) {
      return this.selectedVoiceLoadPromise;
    }

    this.selectedVoiceLoadPromise = (async () => {
      try {
        const savedVoice = await AsyncStorage.getItem('azure_selected_voice');
        if (savedVoice) {
          this.config.selectedVoice = savedVoice;
        }
      } catch {
        console.log(
          'No saved voice found, using default:',
          AZURE_DEFAULTS.defaultVoice
        );
      } finally {
        this.hasLoadedSelectedVoice = true;
      }
    })();

    try {
      await this.selectedVoiceLoadPromise;
    } finally {
      this.selectedVoiceLoadPromise = null;
    }
  }

  async saveSelectedVoice(voiceShortName: string): Promise<void> {
    try {
      await AsyncStorage.setItem('azure_selected_voice', voiceShortName);
      this.config.selectedVoice = voiceShortName;
      console.log('Selected voice saved:', voiceShortName);
    } catch (error) {
      console.error('Error saving selected voice:', error);
    }
  }

  getConfig(): AzureConfig {
    return {
      ...this.config,
    };
  }

  private applyActiveKey(activeKey: AzureSpeechActiveKey): void {
    this.config.subscriptionKey = activeKey.subscriptionKey;
    this.config.region = activeKey.region;
    this.config.activeKeyId = activeKey.keyId;
    this.config.keyVersion = activeKey.version;
  }

  private assertPlaybackCurrent(
    generation: number,
    signal: AbortSignal,
  ): void {
    if (signal.aborted || generation !== this.playbackGeneration) {
      throw createAbortError();
    }
  }

  private async getAccessToken(key: AzureSpeechActiveKey, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) {
      throw createAbortError();
    }

    if (!key.subscriptionKey) {
      throw new Error('Azure Speech key is not configured.');
    }

    const tokenEndpoint = `https://${key.region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`;

    try {
      const response = await fetch(tokenEndpoint, {
        method: 'POST',
        ...(signal ? { signal } : {}),
        headers: {
          'Ocp-Apim-Subscription-Key': key.subscriptionKey,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        if (response.status === 401) {
          throw new AzureSpeechHttpError(
            'Azure subscription key may be expired or invalid.',
            response.status,
            response.statusText,
            errorText,
            true,
          );
        }

        throw new AzureSpeechHttpError(
          `Token request failed: ${response.status} ${response.statusText}`,
          response.status,
          response.statusText,
          errorText
        );
      }

      return await response.text();
    } catch (error) {
      if (!isAbortError(error)) {
        console.error('Error getting access token:', error);
      }
      throw error;
    }
  }

  async validateConfiguration(): Promise<boolean> {
    try {
      await this.getAccessToken(await this.loadSpeechConfig());
      return true;
    } catch (error) {
      console.warn('Azure Speech configuration validation failed:', error);
      return false;
    }
  }

  async speak(
    text: string,
    onStart?: () => void,
    onEnd?: () => void,
    onError?: (error: unknown) => void,
    options?: AzureSpeechOptions
  ): Promise<void> {
    let playbackCompleted = false;
    let hasStartedPlayback = false;
    const playbackGeneration = this.playbackGeneration + 1;
    this.playbackGeneration = playbackGeneration;
    this.activeSynthesisController?.abort();
    this.activeSynthesisController = null;
    await this.stopPlaybackResources();
    if (playbackGeneration !== this.playbackGeneration) {
      return;
    }

    const synthesisController = new AbortController();
    this.activeSynthesisController = synthesisController;
    const { signal } = synthesisController;
    const startPlayback = () => {
      if (!hasStartedPlayback) onStart?.();
      hasStartedPlayback = true;
      this.isSpeaking = true;
    };

    try {
      if (options?.systemVoice) {
        const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
        this.assertPlaybackCurrent(playbackGeneration, signal);
        if (voices.some(v => v.identifier === options.systemVoice && v.language.startsWith('ja'))) {
          await prepareNativeSpeech();
          this.assertPlaybackCurrent(playbackGeneration, signal);
          startPlayback();
          await this.speakWithExpoFallback(text, options, signal, options.systemVoice);
          this.assertPlaybackCurrent(playbackGeneration, signal);
          playbackCompleted = true;
          return;
        }
      }
      // Recordings have fixed pauses. An explicit voice or pause setting wins.
      if (options?.resolveRecording && !options.systemVoice && !options.sentencePauseMs) {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        try {
          const uri = await Promise.race([
            options.resolveRecording(),
            new Promise<null>(resolve => { timeout = setTimeout(() => resolve(null), 4500); }),
          ]);
          this.assertPlaybackCurrent(playbackGeneration, signal);
          if (uri) {
            startPlayback();
            await this.playAudio(uri, playbackGeneration, signal, options.speedMultiplier, options.onRecordingStart);
            this.assertPlaybackCurrent(playbackGeneration, signal);
            playbackCompleted = true;
            return;
          }
        } catch {
          // A timeout or corrupt file is recoverable. A cancelled question is not.
          this.assertPlaybackCurrent(playbackGeneration, signal);
          if (this.currentSound) await this.stopPlaybackResources();
          this.assertPlaybackCurrent(playbackGeneration, signal);
        } finally {
          clearTimeout(timeout);
        }
      }
      const key = await this.loadSpeechConfig();
      this.assertPlaybackCurrent(playbackGeneration, signal);

      console.log(
        `Azure Speech: Starting playback with voice ${this.config.selectedVoice}`
      );

      startPlayback();

      await this.synthesizeWithRotationRetry(
        key,
        text,
        options,
        playbackGeneration,
        signal,
      );
      this.assertPlaybackCurrent(playbackGeneration, signal);
      playbackCompleted = true;
    } catch (error) {
      if (
        isAbortError(error) ||
        signal.aborted ||
        playbackGeneration !== this.playbackGeneration
      ) {
        return;
      }

      console.error('Speech playback failed. Trying a system voice:', error);

      try {
        await this.stopPlaybackResources();
        this.assertPlaybackCurrent(playbackGeneration, signal);

        startPlayback();
        await prepareNativeSpeech();
        this.assertPlaybackCurrent(playbackGeneration, signal);
        const voice = await this.getEnhancedFallbackVoice(options?.systemVoice);
        this.assertPlaybackCurrent(playbackGeneration, signal);
        try {
          await this.speakWithExpoFallback(text, options, signal, voice);
        } catch (voiceError) {
          this.assertPlaybackCurrent(playbackGeneration, signal);
          if (!voice) throw voiceError;
          await this.speakWithExpoFallback(text, options, signal);
        }
        this.assertPlaybackCurrent(playbackGeneration, signal);
        playbackCompleted = true;
      } catch (fallbackError) {
        if (
          isAbortError(fallbackError) ||
          signal.aborted ||
          playbackGeneration !== this.playbackGeneration
        ) {
          return;
        }
        console.error('Expo speech fallback failed:', fallbackError);
        onError?.(fallbackError);
      }
    } finally {
      if (playbackGeneration === this.playbackGeneration) {
        if (this.activeSynthesisController === synthesisController) {
          this.activeSynthesisController = null;
        }
        this.isSpeaking = false;

        if (playbackCompleted) {
          console.log('TTS playback completed');
          onEnd?.();
        }
      }
    }
  }

  private async synthesizeWithRotationRetry(
    key: AzureSpeechActiveKey,
    text: string,
    options: AzureSpeechOptions | undefined,
    playbackGeneration: number,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      await this.synthesizeAndPlay(
        key,
        text,
        options,
        playbackGeneration,
        signal,
      );
      return;
    } catch (error) {
      if (isAbortError(error) || signal.aborted) {
        throw error;
      }
      const unauthorized = error instanceof AzureSpeechHttpError && error.status === 401;
      if (!unauthorized && !this.isQuotaExceededError(error)) throw error;

      // An old installation may still have yesterday's key. Never rotate
      // a replacement that is already working for the rest of the app.
      let next = unauthorized ? await azureSpeechKeyService.refreshActiveKeyFromServer() : key;
      this.assertPlaybackCurrent(playbackGeneration, signal);
      const unchanged = (candidate: AzureSpeechActiveKey) =>
        candidate.keyId === key.keyId && candidate.version === key.version &&
        candidate.region === key.region && candidate.subscriptionKey === key.subscriptionKey;
      // A 401 from synthesis alone may just be a rejected bearer token.
      // Only a rejected subscription key or a quota failure warrants failover.
      if (unchanged(next) && (!unauthorized || error.tokenRejected)) {
        const result = await azureSpeechKeyService.rotateAfterKeyFailure(key.version, key.keyId);
        this.assertPlaybackCurrent(playbackGeneration, signal);
        if (unchanged(result.key)) throw error;
        next = result.key;
      }
      this.applyActiveKey(next);
      await this.synthesizeAndPlay(
        next,
        text,
        options,
        playbackGeneration,
        signal,
      );
    }
  }

  private isQuotaExceededError(error: unknown): boolean {
    if (error instanceof AzureSpeechHttpError) {
      return error.status === 429;
    }

    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return message.includes('429') || message.includes('quota exceeded');
    }

    return false;
  }

  private async synthesizeAndPlay(
    key: AzureSpeechActiveKey,
    text: string,
    options: AzureSpeechOptions | undefined,
    playbackGeneration: number,
    signal: AbortSignal,
  ): Promise<void> {
    const accessToken = await this.getAccessToken(key, signal);
    this.assertPlaybackCurrent(playbackGeneration, signal);
    console.log('Azure Speech: Access token obtained');

    const ssml = this.buildSsml(text, options);

    const speechEndpoint =
      `https://${key.region}.tts.speech.microsoft.com/cognitiveservices/v1`;

    const response = await fetch(speechEndpoint, {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-160kbitrate-mono-mp3',
        'User-Agent': 'WaniKani-RN-App',
      },
      body: ssml,
    });
    this.assertPlaybackCurrent(playbackGeneration, signal);

    if (!response.ok) {
      const errorText = await response.text();
      throw new AzureSpeechHttpError(
        `Speech synthesis failed: ${response.status} ${response.statusText}`,
        response.status,
        response.statusText,
        errorText
      );
    }

    console.log('Azure Speech: Speech synthesis successful');

    const audio = await response.arrayBuffer();
    this.assertPlaybackCurrent(playbackGeneration, signal);
    if (!audio.byteLength) throw new Error('Azure Speech returned empty audio.');
    await this.playAudio(`data:audio/mp3;base64,${Buffer.from(audio).toString('base64')}`, playbackGeneration, signal);
  }

  private getClampedSpeechRate(options?: AzureSpeechOptions): number {
    const speedMultiplier = options?.speedMultiplier ?? 1;
    return Math.max(0.5, Math.min(1.8, 0.9 * speedMultiplier));
  }

  private async getEnhancedFallbackVoice(failedVoice?: string): Promise<string | undefined> {
    if (Platform.OS !== 'ios') return undefined;
    const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
    return voices.find(voice =>
      voice.language.startsWith('ja') && voice.quality === 'Enhanced' &&
      voice.identifier !== failedVoice
    )?.identifier;
  }

  private async speakWithExpoFallback(
    text: string,
    options: AzureSpeechOptions | undefined,
    signal: AbortSignal,
    voice?: string,
  ): Promise<void> {
    const { parts, pause } = sentenceParts(text, options);
    for (const [index, sentence] of parts.entries()) {
      if (index) await waitForPause(pause, signal);
      if (signal.aborted) throw createAbortError();
      await this.speakNativeSentence(sentence, options, voice);
    }
  }

  private async speakNativeSentence(
    text: string,
    options?: AzureSpeechOptions,
    voice?: string,
  ): Promise<void> {
    const fallbackText =
      text.length > Speech.maxSpeechInputLength
        ? text.slice(0, Speech.maxSpeechInputLength)
        : text;

    if (fallbackText.length !== text.length) {
      console.warn(
        `expo-speech fallback text was truncated to ${Speech.maxSpeechInputLength} characters.`
      );
    }

    const rate = this.getClampedSpeechRate(options);

    await new Promise<void>((resolve, reject) => {
      let settled = false;

      const safeResolve = () => {
        if (settled) {
          return;
        }
        settled = true;
        resolve();
      };

      const safeReject = (error: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        reject(error);
      };

      try {
        Speech.speak(fallbackText, {
          language: nativeJapaneseSpeechLanguage(),
          voice,
          rate,
          onDone: safeResolve,
          onStopped: safeResolve,
          onError: (error) => safeReject(error),
        });
      } catch (error) {
        safeReject(error);
      }
    });
  }

  private buildSsml(text: string, options?: AzureSpeechOptions): string {
    const clampedRate = this.getClampedSpeechRate(options);
    const ratePercentage = Math.round((clampedRate - 1) * 100);
    const rateValue = `${ratePercentage >= 0 ? '+' : ''}${ratePercentage}%`;
    const { parts, pause } = sentenceParts(text, options);
    const escapedText = parts.map(part => part
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')).join(`<break time="${pause}ms"/>`);

    return `
        <speak version='1.0' xml:lang='ja-JP'>
          <voice xml:lang='ja-JP' xml:gender='Female' name='${this.config.selectedVoice}'>
            <prosody rate='${rateValue}' pitch='0%'>
              ${escapedText}
            </prosody>
          </voice>
        </speak>
      `;
  }

  private async playAudio(
    uri: string,
    playbackGeneration: number,
    signal: AbortSignal,
    rate = 1,
    onPlaying?: () => void,
  ): Promise<void> {
    let createdSound: any = null;

    try {
      this.assertPlaybackCurrent(playbackGeneration, signal);

      if (Platform.OS === 'ios') {
        try {
          await AudioSessionManager.overrideSpeaker();
          this.assertPlaybackCurrent(playbackGeneration, signal);
          console.log(
            'Audio session overridden to use speaker before Azure TTS playback'
          );
        } catch (error) {
          if (isAbortError(error)) {
            throw error;
          }
          console.warn('Failed to override audio session:', error);
        }
      }

      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: false,
      });
      this.assertPlaybackCurrent(playbackGeneration, signal);

      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: false, ...(rate !== 1 ? { rate, shouldCorrectPitch: true } : {}) }
      );
      createdSound = sound;
      this.assertPlaybackCurrent(playbackGeneration, signal);

      this.currentSound = sound;
      // Cleanup ownership transfers to the service once the sound is current.
      // A later stop may detach it while this playback's abort handler runs.
      createdSound = null;

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const startup = setTimeout(() => {
          settle(() => reject(new Error('Audio playback did not start.')));
        }, 5000);
        const settle = (operation: () => void) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(startup);
          signal.removeEventListener('abort', handleAbort);
          operation();
        };
        const handleAbort = () => settle(() => reject(createAbortError()));

        signal.addEventListener('abort', handleAbort, { once: true });
        if (signal.aborted) {
          handleAbort();
          return;
        }
        sound.setOnPlaybackStatusUpdate((status) => {
          if (settled) return;
          if (status.isLoaded) {
            if (status.isPlaying || status.positionMillis > 0) {
              clearTimeout(startup);
              onPlaying?.();
              onPlaying = undefined;
            }
            if (status.didJustFinish) {
              console.log('Azure Speech: Audio playback finished');
              settle(resolve);
            }
          } else if (!status.isLoaded && status.error) {
            console.error('Azure Speech: Audio playback error:', status.error);
            settle(() => reject(new Error(status.error)));
          }
        });

        void sound.playAsync().catch((error: unknown) => {
          settle(() => reject(error));
        });
      });
    } catch (error) {
      if (
        createdSound &&
        typeof createdSound.unloadAsync === 'function'
      ) {
        try {
          await createdSound.unloadAsync();
        } catch {
          // Best-effort cleanup for a sound cancelled while it was loading.
        }
      }
      if (!isAbortError(error)) {
        console.error('Azure Speech: Audio playback error:', error);
      }
      throw error;
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.speak('テスト');
      return true;
    } catch (error) {
      console.error('Azure Speech connection test failed:', error);
      return false;
    }
  }

  private async stopPlaybackResources(): Promise<void> {
    const playbackGeneration = this.playbackGeneration;
    const sound = this.currentSound;
    this.currentSound = null;

    try {
      await Speech.stop();
    } catch (error) {
      console.error('Error stopping expo speech fallback:', error);
    }

    if (sound) {
      try {
        await sound.stopAsync();
        await sound.unloadAsync();
        console.log('Azure Speech: Stopped and unloaded current audio');
      } catch (error) {
        console.error('Error stopping Azure speech audio:', error);
      }
    }

    if (playbackGeneration === this.playbackGeneration) {
      this.isSpeaking = false;
    }
  }

  async stop(): Promise<void> {
    this.playbackGeneration += 1;
    this.activeSynthesisController?.abort();
    this.activeSynthesisController = null;
    await this.stopPlaybackResources();
  }

  isCurrentlySpeaking(): boolean {
    return this.isSpeaking;
  }
}

export const azureSpeechService = new AzureSpeechService();

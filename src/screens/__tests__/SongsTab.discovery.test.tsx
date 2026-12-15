import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React from "react";
import { Dimensions, Image, Platform, StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import SongsTab from "../../../app/(app)/(tabs)/songs";
import type { SpotifyTrack } from "../../services/spotifyService";
import { errorService } from "../../services/errorService";

const mockSettings = {
  songsPlaybackSource: "youtube",
  appleMusicAuthStatus: "notDetermined",
  spotifyAuthStatus: "notConnected",
};
const mockSpotifyService = {
  hasClientCredentials: jest.fn(() => true),
  getNewJapaneseReleases: jest.fn(),
  getPopularJapaneseSongs: jest.fn(),
  getAnimeSongs: jest.fn(),
  getUserPlaylists: jest.fn(),
  searchTracks: jest.fn(),
};
const mockAppleMusicService = {
  getNewJapaneseReleases: jest.fn(),
  getPopularJapaneseSongs: jest.fn(),
  getAnimeSongs: jest.fn(),
  getUserPlaylists: jest.fn(),
};
const track: SpotifyTrack = {
  id: "recovered-song", title: "Recovered song", artist: "Artist", artistId: "artist",
  albumArt: "https://example.com/cover.jpg", url: "https://open.spotify.com/track/recovered-song",
  previewUrl: null, duration: 120000, albumName: "Album", releaseDate: "2026-10-01",
};
let mockHistory: SpotifyTrack[] = [];
const mockLegacyGetInfo = jest.fn();
const mockLegacyDownload = jest.fn();
const mockWriteFile = jest.fn(async (_content: string) => {});

jest.mock("../../utils/store", () => ({
  useSettingsStore: (selector: (settings: typeof mockSettings) => unknown) =>
    selector(mockSettings),
}));
jest.mock("../../services/spotifyService", () => ({
  get spotifyService() { return mockSpotifyService; },
}));
jest.mock("../../services/appleMusicService", () => ({
  get appleMusicService() { return mockAppleMusicService; },
}));
jest.mock("../../services/errorService", () => ({
  errorService: { logError: jest.fn(async () => {}) },
}));
jest.mock("../../hooks/useActivityTracking", () => ({ useActivityTracking: jest.fn() }));
let mockSupportsNativeTabs = false;
jest.mock("../../utils/nativeTabs", () => ({ supportsNativeTabs: () => mockSupportsNativeTabs }));
jest.mock("../../components/CoachMarks", () => ({ CoachMarks: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("@shopify/flash-list", () => ({ FlashList: () => null }));
jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  Directory: class {
    uri: string;
    constructor(parent: string, name: string) { this.uri = `${parent}/${name}`; }
    create() {}
  },
  File: class {
    get exists() { return mockHistory.length > 0; }
    async text() { return JSON.stringify(mockHistory); }
    write(content: string) { return mockWriteFile(content); }
  },
  getInfoAsync: async () => { throw new Error("Use the legacy entry point"); },
  downloadAsync: async () => { throw new Error("Use the legacy entry point"); },
}));
jest.mock("expo-file-system/legacy", () => ({
  getInfoAsync: (uri: string) => mockLegacyGetInfo(uri),
  downloadAsync: (url: string, uri: string) => mockLegacyDownload(url, uri),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      primary: "#6d28d9", textColor: "#111111", textSecondary: "#666666",
      textLight: "#888888", border: "#dddddd", cardBackground: "#ffffff",
      backgroundColor: "#f5f5f5", error: "#dc2626",
    },
  }),
}));

describe("Music discovery connection messages", () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockHistory = [];
    mockSupportsNativeTabs = false;
    mockLegacyGetInfo.mockResolvedValue({ exists: false });
    mockLegacyDownload.mockResolvedValue({ status: 200 });
    consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    mockSettings.songsPlaybackSource = "youtube";
    mockSettings.appleMusicAuthStatus = "notDetermined";
    mockSettings.spotifyAuthStatus = "notConnected";
    mockSpotifyService.hasClientCredentials.mockReturnValue(true);
    jest.mocked(AsyncStorage.getItem).mockResolvedValue("true");
    mockSpotifyService.getNewJapaneseReleases.mockResolvedValue([]);
    mockSpotifyService.getPopularJapaneseSongs.mockResolvedValue([]);
    mockSpotifyService.getAnimeSongs.mockResolvedValue([]);
    mockSpotifyService.getUserPlaylists.mockResolvedValue([]);
    mockSpotifyService.searchTracks.mockResolvedValue([]);
    jest.mocked(errorService.logError).mockResolvedValue(undefined);
    mockAppleMusicService.getNewJapaneseReleases.mockResolvedValue([]);
    mockAppleMusicService.getPopularJapaneseSongs.mockResolvedValue([]);
    mockAppleMusicService.getAnimeSongs.mockResolvedValue([]);
    mockAppleMusicService.getUserPlaylists.mockResolvedValue([]);
  });

  afterEach(() => consoleError.mockRestore());

  it("reuses cached history artwork through the supported legacy filesystem entry point", async () => {
    mockHistory = [track];
    mockLegacyGetInfo.mockResolvedValue({ exists: true });
    const screen = render(<SongsTab />);
    const cachedUri = `file:///cache/songs/song-images/${track.id}.jpg`;

    await waitFor(() => expect(mockLegacyGetInfo).toHaveBeenCalledWith(cachedUri));
    await waitFor(() => expect(
      screen.UNSAFE_getAllByType(Image).some(image => image.props.source?.uri === cachedUri),
    ).toBe(true));
    expect(mockLegacyDownload).not.toHaveBeenCalled();
  });

  it("downloads artwork when selecting a song whose image is not cached", async () => {
    mockSpotifyService.getPopularJapaneseSongs.mockResolvedValue([track]);
    const screen = render(<SongsTab />);
    await waitFor(() => expect(screen.getByText(track.title)).toBeTruthy());

    fireEvent.press(screen.getByText(track.title));

    await waitFor(() => expect(mockLegacyDownload).toHaveBeenCalledWith(
      track.albumArt, `file:///cache/songs/song-images/${track.id}.jpg`,
    ));
    expect(mockWriteFile).toHaveBeenCalledWith(expect.stringContaining(track.id));
  });

  it("does not call an empty successful catalog response a WiFi problem", async () => {
    const screen = render(<SongsTab />);

    await waitFor(() => expect(mockSpotifyService.getAnimeSongs).toHaveBeenCalled());
    await waitFor(() => {
      expect(screen.queryAllByText(/Connect to WiFi/)).toHaveLength(0);
      expect(screen.getAllByText("No songs found. Try searching for an artist or song.")).toHaveLength(3);
    });
    expect(errorService.logError).not.toHaveBeenCalled();
  });

  it("shows request failures and lets a failed section recover without reloading the others", async () => {
    mockSpotifyService.getPopularJapaneseSongs.mockRejectedValue(new TypeError("Network request failed"));
    const screen = render(<SongsTab />);

    await waitFor(() => expect(screen.getByText("Could not load songs from Spotify. Please try again.")).toBeTruthy());
    expect(screen.queryAllByText(/Connect to WiFi/)).toHaveLength(0);
    expect(screen.getAllByText("No songs found. Try searching for an artist or song.")).toHaveLength(2);

    mockSpotifyService.getPopularJapaneseSongs.mockResolvedValue([track]);
    fireEvent.press(screen.getByLabelText("Retry Popular J-Pop"));

    await waitFor(() => expect(screen.getByText("Recovered song")).toBeTruthy());
    expect(screen.queryByText(/Could not load songs/)).toBeNull();
    expect(mockSpotifyService.getPopularJapaneseSongs).toHaveBeenCalledTimes(2);
    expect(mockSpotifyService.getNewJapaneseReleases).toHaveBeenCalledTimes(1);
    expect(mockSpotifyService.getAnimeSongs).toHaveBeenCalledTimes(1);
  });

  it("keeps missing build configuration separate from request failures", async () => {
    mockSpotifyService.hasClientCredentials.mockReturnValue(false);
    const screen = render(<SongsTab />);

    await waitFor(() => expect(screen.getAllByText("Spotify song search is unavailable in this build")).toHaveLength(3));
    expect(mockSpotifyService.getNewJapaneseReleases).not.toHaveBeenCalled();
    expect(screen.queryByText("Try again")).toBeNull();
  });

  it("offers the same recovery for Apple Music even without Spotify catalog credentials", async () => {
    mockSettings.songsPlaybackSource = "appleMusic";
    mockSettings.appleMusicAuthStatus = "authorized";
    mockSpotifyService.hasClientCredentials.mockReturnValue(false);
    mockAppleMusicService.getAnimeSongs.mockRejectedValue(new Error("Apple feed unavailable"));
    const screen = render(<SongsTab />);

    await waitFor(() => expect(screen.getByText("Could not load songs from Apple Music. Please try again.")).toBeTruthy());
    expect(errorService.logError).toHaveBeenCalledWith(expect.any(Error), {
      extra: { context: "music", provider: "apple", operation: "discovery", section: "anime", statusCode: null, errorName: "Error" },
    });
    mockAppleMusicService.getAnimeSongs.mockResolvedValue([track]);
    fireEvent.press(screen.getByLabelText("Retry Anime Openings & Endings"));

    await waitFor(() => expect(screen.getByText("Recovered song")).toBeTruthy());
    expect(mockSpotifyService.getAnimeSongs).not.toHaveBeenCalled();
  });

  it("asks for Apple Music authorization without attempting catalog requests", async () => {
    mockSettings.songsPlaybackSource = "appleMusic";
    const screen = render(<SongsTab />);

    await waitFor(() => expect(screen.getAllByText("Authorize Apple Music in Settings to load songs")).toHaveLength(3));
    expect(mockAppleMusicService.getNewJapaneseReleases).not.toHaveBeenCalled();
    expect(screen.queryByText("Try again")).toBeNull();
  });

  it("ignores late discovery responses after switching music providers", async () => {
    let resolve!: (songs: SpotifyTrack[]) => void;
    mockSpotifyService.getNewJapaneseReleases.mockReturnValue(new Promise<SpotifyTrack[]>((fulfill) => { resolve = fulfill; }));
    const screen = render(<SongsTab />);
    await waitFor(() => expect(mockSpotifyService.getNewJapaneseReleases).toHaveBeenCalled());

    mockSettings.songsPlaybackSource = "appleMusic";
    mockSettings.appleMusicAuthStatus = "authorized";
    mockAppleMusicService.getNewJapaneseReleases.mockResolvedValue([track]);
    screen.rerender(<SongsTab />);
    await waitFor(() => expect(screen.getByText("Recovered song")).toBeTruthy());

    await act(async () => resolve([{ ...track, title: "Stale Spotify song" }]));
    expect(screen.queryByText("Stale Spotify song")).toBeNull();
    expect(screen.getByText("Recovered song")).toBeTruthy();
  });

  it("reports all failed discovery sections with provider and HTTP status", async () => {
    const failure = new Error("Spotify API error: 403");
    mockSpotifyService.getNewJapaneseReleases.mockRejectedValue(failure);
    mockSpotifyService.getPopularJapaneseSongs.mockRejectedValue(failure);
    mockSpotifyService.getAnimeSongs.mockRejectedValue(failure);
    render(<SongsTab />);

    await waitFor(() => expect(errorService.logError).toHaveBeenCalledTimes(3));
    for (const section of ["releases", "popular", "anime"]) {
      expect(errorService.logError).toHaveBeenCalledWith(failure, {
        extra: { context: "music", provider: "spotify", operation: "discovery", section, statusCode: 403, errorName: "Error" },
      });
    }
  });

  it("reports search failures without recording the user's search text", async () => {
    const failure = new TypeError("Network request failed");
    mockSpotifyService.searchTracks.mockRejectedValue(failure);
    const screen = render(<SongsTab />);
    fireEvent.changeText(screen.getByPlaceholderText("Search Spotify songs..."), "private search text");

    await waitFor(() => expect(errorService.logError).toHaveBeenCalledWith(failure, {
      extra: { context: "music", provider: "spotify", operation: "search", statusCode: null, errorName: "TypeError" },
    }));
  });

  it("reports playlist failures while letting the screen finish loading", async () => {
    mockSettings.songsPlaybackSource = "spotify";
    mockSettings.spotifyAuthStatus = "authorized";
    const failure = new Error("Spotify API error: 429");
    mockSpotifyService.getUserPlaylists.mockRejectedValue(failure);
    const screen = render(<SongsTab />);

    await waitFor(() => expect(errorService.logError).toHaveBeenCalledWith(failure, {
      extra: { context: "music", provider: "spotify", operation: "playlists", statusCode: 429, errorName: "Error" },
    }));
    expect(screen.queryByText(/Playlists/)).toBeNull();
    expect(screen.getAllByText("No songs found. Try searching for an artist or song.")).toHaveLength(3);
  });

  it("keeps the retry available when Supabase logging fails", async () => {
    jest.mocked(errorService.logError).mockRejectedValue(new Error("Supabase unavailable"));
    mockSpotifyService.getAnimeSongs.mockRejectedValue("Spotify auth error: 401");
    const screen = render(<SongsTab />);

    await waitFor(() => expect(screen.getByLabelText("Retry Anime Openings & Endings")).toBeTruthy());
    expect(errorService.logError).toHaveBeenCalledWith(expect.objectContaining({ message: "Spotify auth error: 401" }), {
      extra: { context: "music", provider: "spotify", operation: "discovery", section: "anime", statusCode: 401, errorName: "Error" },
    });
  });

  it("avoids +20pt header top-padding overshoot on Duo Unfolded Landscape and iPadOS 26/27 NativeTabs", async () => {
    const originalWindow = Dimensions.get("window");
    const originalScreen = Dimensions.get("screen");
    const originalOS = Object.getOwnPropertyDescriptor(Platform, "OS");
    const originalIsPad = Object.getOwnPropertyDescriptor(Platform, "isPad");
    const originalConstants = Object.getOwnPropertyDescriptor(Platform, "constants");
    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      mockSupportsNativeTabs = true;

      const findHeaderPaddingTop = (view: ReturnType<typeof render>) => {
        let cursor = view.getByText("Music").parent;
        while (cursor) {
          const style = StyleSheet.flatten(cursor.props?.style);
          if (typeof style?.paddingTop === "number") {
            return style.paddingTop;
          }
          cursor = cursor.parent;
        }
        return undefined;
      };

      // 1. Duo Unfolded Landscape (951x669, right:84, top:0, phone idiom): must stay 16pt (not 36pt)
      Object.defineProperty(Platform, "isPad", { configurable: true, value: false });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "phone" },
      });
      act(() => Dimensions.set({ window: { ...originalWindow, width: 951, height: 669 } }));
      const duoView = render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, right: 84, bottom: 20, left: 0 }}>
          <SongsTab />
        </SafeAreaInsetsContext.Provider>,
      );
      expect(findHeaderPaddingTop(duoView)).toBe(16);
      duoView.unmount();

      // 2. iPad mini Portrait (756x1158, status-bar-only top:32): clears top NativeTabs at 80pt
      Object.defineProperty(Platform, "isPad", { configurable: true, value: true });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "pad" },
      });
      act(() => Dimensions.set({ window: { ...originalWindow, width: 756, height: 1158 } }));
      const ipadStatusOnly = render(
        <SafeAreaInsetsContext.Provider value={{ top: 32, right: 0, bottom: 20, left: 0 }}>
          <SongsTab />
        </SafeAreaInsetsContext.Provider>,
      );
      expect(findHeaderPaddingTop(ipadStatusOnly)).toBe(80);
      ipadStatusOnly.unmount();

      // 3. iPadOS 26/27 when insets.top already includes top NativeTabs (top:88): stays 88pt (never 108pt)
      const ipadNativeTop = render(
        <SafeAreaInsetsContext.Provider value={{ top: 88, right: 0, bottom: 20, left: 0 }}>
          <SongsTab />
        </SafeAreaInsetsContext.Provider>,
      );
      expect(findHeaderPaddingTop(ipadNativeTop)).toBe(88);
      ipadNativeTop.unmount();
    } finally {
      act(() => Dimensions.set({ window: originalWindow, screen: originalScreen }));
      if (originalOS) Object.defineProperty(Platform, "OS", originalOS);
      if (originalIsPad) {
        Object.defineProperty(Platform, "isPad", originalIsPad);
      } else {
        delete (Platform as { isPad?: boolean }).isPad;
      }
      if (originalConstants) Object.defineProperty(Platform, "constants", originalConstants);
    }
  });
});

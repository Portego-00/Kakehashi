import { PATCH_NOTES, getCurrentPatchNotesVersion } from "../patchNotes";

describe("patch notes", () => {
  it("links the Bunpro launch to its connection settings", () => {
    const release = PATCH_NOTES.find(note => note.version === "1.6.10");
    const change = release?.changes.find(item => item.title === "Bunpro on mobile");
    expect(change?.description).toContain("Settings → Bunpro");
    expect(change?.description).not.toMatch(/preview|beta/i);
    expect(change?.image?.source).toBeDefined();
    expect(change?.image?.alt).toContain("Bunpro grammar review");
    expect(change?.link).toMatchObject({ route: "/settings", params: { category: "bunpro" } });
  });

  it("announces level goals and the optional pace planner on October 5", () => {
    expect(PATCH_NOTES.find((note) => note.version === "1.4.22")).toMatchObject({
      version: "1.4.22",
      date: "2026-10-05",
      changes: expect.arrayContaining([
        expect.objectContaining({
          type: "feature",
          title: "Level Goals",
          link: { route: "/(app)/(tabs)/progress", label: "Set a Level Goal" },
        }),
        expect.objectContaining({
          type: "feature",
          title: "Plan Your Pace",
          description: expect.stringContaining("off by default"),
          link: {
            route: "/home-customization-settings",
            label: "Enable Plan Your Pace",
          },
        }),
      ]),
    });
  });
  it("keeps the newest release first and reports its version", () => {
    const versions = PATCH_NOTES.map((note) => note.version);
    const newestFirst = [...versions].sort((a, b) =>
      b.localeCompare(a, "en", { numeric: true }),
    );

    expect(versions.length).toBeGreaterThan(0);
    expect(versions).toEqual(newestFirst);
    expect(getCurrentPatchNotesVersion()).toBe(newestFirst[0]);
  });

  it("preserves the JLPT announcement in its original release", () => {
    const jlptRelease = PATCH_NOTES.find((note) => note.version === "1.4.8");
    expect(
      jlptRelease?.changes.find((change) => change.title === "JLPT Quizzes"),
    ).toMatchObject({
      type: "feature",
      link: {
        route: "/jlpt",
        label: "Open JLPT Quizzes",
      },
    });
  });

  it("preserves both announcements in the September 12 release", () => {
    expect(PATCH_NOTES.find((note) => note.version === "1.4.13")).toMatchObject(
      {
        version: "1.4.13",
        date: "2026-09-12",
        changes: expect.arrayContaining([
          expect.objectContaining({
            type: "feature",
            title: "Fully Hidden Translations",
          }),
          expect.objectContaining({
            type: "fix",
            title: "Multiple Choice Answers",
          }),
        ]),
      },
    );
  });

  it("preserves the Word Search announcement in its original release", () => {
    const wordSearchRelease = PATCH_NOTES.find(
      (note) => note.version === "1.4.7",
    );
    expect(wordSearchRelease).toMatchObject({
      version: "1.4.7",
      date: "2026-08-30",
    });
    expect(
      wordSearchRelease?.changes.find(
        (change) => change.title === "Word Search",
      ),
    ).toMatchObject({
      type: "feature",
      link: {
        route: "/word-search-config",
        label: "Play Word Search",
      },
    });
  });
});

describe("December 13 platform-specific announcements", () => {
  it.each([
    ["android", 36, false],
    ["ios", "16.7", false],
    ["ios", "17.0", true],
    ["ios", "26.3", true],
  ] as const)("shows supported changes on %s %s", (os, version, widgets) => {
    jest.isolateModules(() => {
      jest.doMock("react-native", () => ({ Platform: { OS: os, Version: version } }));
      const { PATCH_NOTES } = jest.requireActual<typeof import("../patchNotes")>("../patchNotes");
      const release = PATCH_NOTES.find((note) => note.date === "2026-12-13")!;
      const descriptions = release.changes.map((item) => item.description).join(" ");
      expect(release.changes.some((item) => item.title === "Home Screen Widgets")).toBe(widgets);
      expect(descriptions.includes("Back now asks")).toBe(os === "android");
      expect(descriptions.includes("installed voice")).toBe(os === "ios");
    });
    jest.dontMock("react-native");
  });
});

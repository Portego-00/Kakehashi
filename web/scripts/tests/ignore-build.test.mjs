import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import config from "../../vercel.json";

const repo = mkdtempSync(join(tmpdir(), "web-build-"));
const web = join(repo, "web");
const git = (...args) => execFileSync("git", args, {
  cwd: repo,
  encoding: "utf8",
  env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null" },
}).trim();

function commit(...files) {
  for (const file of files) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), "change");
  }
  git("add", ".");
  git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "test");
  return git("rev-parse", "HEAD");
}

function decision(base, overrides = {}, cwd = web) {
  return spawnSync(config.ignoreCommand, {
    cwd,
    shell: true,
    env: {
      PATH: process.env.PATH,
      VERCEL_ENV: "production",
      VERCEL_GIT_COMMIT_REF: "main",
      VERCEL_GIT_PREVIOUS_SHA: base,
      ...overrides,
    },
  }).status;
}

beforeAll(() => {
  git("init", "-q");
  mkdirSync(join(web, "scripts"), { recursive: true });
  copyFileSync(join(import.meta.dirname, "../../../.vercelignore"), join(repo, ".vercelignore"));
  copyFileSync(join(import.meta.dirname, "../ignore-build.sh"), join(web, "scripts/ignore-build.sh"));
  commit("README.md");
  commit("web/src/initial.tsx");
  commit("app/initial.tsx");
  git("branch", "mobile-only");
});
afterAll(() => rmSync(repo, { recursive: true, force: true }));

it("can still compare a shallow clone after Vercel removes ignored files", () => {
  const clone = mkdtempSync(join(tmpdir(), "web-clone-"));
  try {
    git("clone", "--quiet", "--no-local", "--depth=3", "--branch=mobile-only", repo, clone);
    const files = readdirSync(clone, { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => relative(clone, join(entry.parentPath, entry.name)));
    const ignored = execFileSync("git", [
      "-c", `core.excludesFile=${join(clone, ".vercelignore")}`, "check-ignore", "--no-index", "--stdin",
    ], { cwd: clone, input: files.join("\n"), encoding: "utf8" }).trim().split("\n");
    expect(ignored).toContain("app/initial.tsx");
    expect(ignored).toContain(".git/config");
    for (const file of ignored) rmSync(join(clone, file));
    expect(decision(git("rev-parse", "mobile-only^"), {}, join(clone, "web"))).toBe(0);
    expect(decision(git("rev-parse", "mobile-only^^"), {}, join(clone, "web"))).toBe(1);
  } finally {
    rmSync(clone, { recursive: true, force: true });
  }
});

it("blocks branches and PR previews before checking the diff", () => {
  expect(config.git.deploymentEnabled).toEqual({ "**": false, main: true });
  expect(decision("", { VERCEL_GIT_COMMIT_REF: "" })).toBe(0);
  expect(decision("", { VERCEL_GIT_COMMIT_REF: "codex/a/b" })).toBe(0);
  expect(decision("", { VERCEL_ENV: "preview" })).toBe(0);
  expect(decision("", { VERCEL_GIT_PULL_REQUEST_ID: "123" })).toBe(0);
});

it("builds when the last successful deployment is unknown or unavailable", () => {
  expect(decision("")).toBe(1);
  expect(decision("a".repeat(40))).toBe(1);
});

it.each([
  [0, "mobile", "app/home.tsx", "src/utils/store.ts", "src/features/level-goals/use-level-goals.ts", "assets/icon.png"],
  [0, "docs", "docs/screenshot.png", "web/docs/diagram.svg", "web/README.md", "shared/README.md"],
  [1, "shared library", "shared/wanikani-srs.ts"],
  [1, "shared utility", "src/utils/answerChecker.ts"],
  [1, "shared level goals", "src/features/level-goals/planner.ts"],
  [1, "shared settings", "src/ui/settings/row-icons.ts"],
  [1, "shared data", "assets/pitch/wanikani_pitch_accents.json"],
  [1, "shared font", "assets/fonts/ReggaeOne-Regular.ttf"],
  [1, "mixed", "app/settings.tsx", "web/package-lock.json"],
])("returns %i for %s changes", (expected, _name, ...files) => {
  const base = git("rev-parse", "HEAD");
  commit(...files);
  expect(decision(base)).toBe(expected);
});

it("includes earlier commits in the push and detects moves out of web", () => {
  const base = git("rev-parse", "HEAD");
  commit("web/src/page.tsx");
  const current = commit("docs/guide.md");
  expect(decision(base)).toBe(1);
  renameSync(join(web, "src/page.tsx"), join(repo, "page.tsx"));
  commit();
  expect(decision(current)).toBe(1);
});

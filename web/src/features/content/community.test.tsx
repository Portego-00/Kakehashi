import type { AnchorHTMLAttributes, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({
  push: vi.fn<(href: string) => void>(),
  replace: vi.fn<(href: string) => void>(),
}));
const session = vi.hoisted(() => ({ username: "Viewer" }));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode; href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

vi.mock("@/lib/session", () => ({
  useSession: () => ({ user: { data: { username: session.username } }, isDemo: false }),
}));

vi.mock("@/features/settings/use-workspace-preferences", () => ({
  useWebSettings: () => ({ profile: { gravatarEmail: "myemailaddress@example.com" } }),
}));

import { CommunityWorkspace, IssueDetailWorkspace, NewIssueWorkspace } from "./community";

function renderBoard() {
  return render(<QueryClientProvider client={new QueryClient()}><CommunityWorkspace /></QueryClientProvider>);
}

const CREATED_AT = "2026-08-30T10:00:00.000Z";
const ISSUE_GRAVATAR_HASH = "b58996c504c5638798eb6b511e6f49af";
const COMMENT_GRAVATAR_HASH = "0bc83cb571cd1c50ba6f3e8a78ef1346";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function authorAvatar(container: HTMLElement, hash: string) {
  return container.querySelector<HTMLImageElement>(`img[src*="${hash}"]`);
}

describe("community author identity", () => {
  beforeEach(() => {
    window.localStorage.clear();
    router.push.mockReset();
    router.replace.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the issue author's Gravatar and server-provided DEV and Supporter flags", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => jsonResponse({
      configured: true,
      writable: true,
      counts: { open: 1, closed: 0 },
      hasMore: false,
      items: [{
        id: "issue-1",
        user_username: "Portego",
        user_level: 60,
        user_gravatar_hash: ISSUE_GRAVATAR_HASH,
        is_developer: true,
        is_patreon_supporter: true,
        title: "Profile identity issue",
        content: "The issue author should retain their public community identity.",
        status: "open",
        labels: [],
        created_at: CREATED_AT,
        updated_at: CREATED_AT,
        likes_count: 0,
        reply_count: 0,
      }],
    })));

    renderBoard();

    const issue = (await screen.findByRole("heading", { name: "Profile identity issue" })).closest("article");
    expect(issue).not.toBeNull();
    const issueView = within(issue!);

    expect.soft(authorAvatar(issue!, ISSUE_GRAVATAR_HASH)).not.toBeNull();
    expect.soft(issueView.queryByText("DEV", { exact: true })).toBeInTheDocument();
    expect.soft(issueView.queryByText("Supporter", { exact: true })).toBeInTheDocument();
  });

  it("shows the author's initial placeholder when no Gravatar is available", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => jsonResponse({
      configured: true,
      writable: true,
      counts: { open: 1, closed: 0 },
      hasMore: false,
      items: [{
        id: "issue-1",
        user_username: "Learner",
        user_level: 12,
        user_gravatar_hash: null,
        is_developer: false,
        is_patreon_supporter: false,
        title: "Issue without a Gravatar",
        content: "The author should keep the original neutral placeholder.",
        status: "open",
        labels: [],
        created_at: CREATED_AT,
        updated_at: CREATED_AT,
        likes_count: 0,
        reply_count: 0,
      }],
    })));

    renderBoard();

    const issue = (await screen.findByRole("heading", { name: "Issue without a Gravatar" })).closest("article");
    expect(issue).not.toBeNull();
    const authorMark = issue!.firstElementChild as HTMLElement;
    const avatar = authorMark.firstElementChild as HTMLElement;

    expect.soft(avatar).toHaveTextContent("L");
    expect.soft(authorMark.querySelector('img[src*="kakehashi-mark.png"]')).not.toBeInTheDocument();
    expect.soft(authorMark.querySelector('img[src*="gravatar.com"]')).not.toBeInTheDocument();
  });

  it("shows a comment author's Gravatar and server-provided DEV and Supporter flags", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => jsonResponse({
      configured: true,
      writable: true,
      canManage: false,
      commentsHasMore: false,
      issue: {
        id: "issue-1",
        user_username: "Learner",
        user_level: 12,
        user_gravatar_hash: null,
        is_developer: false,
        is_patreon_supporter: false,
        title: "Comment identity issue",
        content: "The reply author metadata is returned with the thread.",
        status: "open",
        labels: [],
        created_at: CREATED_AT,
        updated_at: CREATED_AT,
        likes_count: 0,
        reply_count: 1,
      },
      comments: [{
        id: "comment-1",
        issue_id: "issue-1",
        user_username: "Portego",
        user_level: 60,
        user_gravatar_hash: COMMENT_GRAVATAR_HASH,
        is_developer: true,
        is_patreon_supporter: true,
        content: "This reply should show the author's community identity.",
        created_at: CREATED_AT,
        updated_at: CREATED_AT,
        likes_count: 0,
        reply_to_comment_id: null,
      }],
    })));

    render(<IssueDetailWorkspace id="issue-1" />);

    const comment = (await screen.findByText("This reply should show the author's community identity.")).closest("article");
    expect(comment).not.toBeNull();
    const commentView = within(comment!);

    expect.soft(authorAvatar(comment!, COMMENT_GRAVATAR_HASH)).not.toBeNull();
    expect.soft(commentView.queryByText("DEV", { exact: true })).toBeInTheDocument();
    expect.soft(commentView.queryByText("Supporter", { exact: true })).toBeInTheDocument();
  });

  it("attaches the saved Gravatar email when creating an issue", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ item: { id: "new-issue" } }));
    vi.stubGlobal("fetch", fetchMock);

    render(<NewIssueWorkspace />);
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: "Profile identity issue" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Details" }), { target: { value: "The post should retain its Gravatar identity." } });
    fireEvent.click(screen.getByRole("button", { name: "Submit issue" }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/community/new-issue"));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(post).toBeDefined();
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      action: "createIssue",
      gravatarEmail: "myemailaddress@example.com",
    });
  });

  it("attaches the saved Gravatar email when creating a comment", async () => {
    const thread = {
      id: "issue-1",
      user_username: "Learner",
      user_level: 12,
      user_gravatar_hash: null,
      is_developer: false,
      is_patreon_supporter: false,
      title: "Comment identity issue",
      content: "The reply author metadata is returned with the thread.",
      status: "open",
      labels: [],
      created_at: CREATED_AT,
      updated_at: CREATED_AT,
      likes_count: 0,
      reply_count: 0,
    };
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => init?.method === "POST"
      ? jsonResponse({ item: { id: "new-comment", issue_id: thread.id, user_username: "Viewer", content: "Keep my avatar on this reply.", created_at: CREATED_AT, likes_count: 0 } })
      : jsonResponse({ configured: true, writable: true, canManage: false, commentsHasMore: false, issue: thread, comments: [] }));
    vi.stubGlobal("fetch", fetchMock);

    render(<IssueDetailWorkspace id={thread.id} />);
    const reply = await screen.findByRole("textbox", { name: "Reply as Viewer" });
    fireEvent.change(reply, { target: { value: "Keep my avatar on this reply." } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      action: "addComment",
      gravatarEmail: "myemailaddress@example.com",
    });
  });
});

describe("community status controls", () => {
  const issue = { id: "issue-1", user_username: "Author", title: "Status controls", content: "A reported problem.", status: "open", created_at: CREATED_AT, updated_at: CREATED_AT, likes_count: 0, reply_count: 0 };
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("closes and reopens with server permission without displaying Delete", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => init?.method === "POST"
      ? jsonResponse({ item: { ...issue, status: JSON.parse(String(init.body)).status } })
      : jsonResponse({ issue, comments: [], writable: true, canManage: false, canUpdateStatus: true }));
    vi.stubGlobal("fetch", fetchMock);
    render(<IssueDetailWorkspace id={issue.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Close issue" }));
    expect(await screen.findByRole("button", { name: "Reopen issue" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reopen issue" }));
    expect(await screen.findByRole("button", { name: "Close issue" })).toBeEnabled();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { action: "updateStatus", issueId: issue.id, status: "closed" },
      { action: "updateStatus", issueId: issue.id, status: "open" },
    ]);
  });

  it.each([{ writable: true, canUpdateStatus: false }, { writable: false, canUpdateStatus: true }])("hides unavailable status controls (%j)", async (permissions) => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => jsonResponse({ issue, comments: [], canManage: false, ...permissions })));
    render(<IssueDetailWorkspace id={issue.id} />);
    await screen.findByRole("heading", { name: issue.title });
    expect(screen.queryByRole("button", { name: "Close issue" })).not.toBeInTheDocument();
  });

  it("keeps the issue open and reports a failed close", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (_url, init) => init?.method === "POST"
      ? new Response(JSON.stringify({ error: "The status could not be changed." }), { status: 502 })
      : jsonResponse({ issue, comments: [], writable: true, canUpdateStatus: true, canManage: false })));
    render(<IssueDetailWorkspace id={issue.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Close issue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The status could not be changed.");
    expect(screen.getByRole("button", { name: "Close issue" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Reopen issue" })).not.toBeInTheDocument();
  });
});

describe("liker tooltips across community views", () => {
  beforeEach(() => { session.username = "Portego"; });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); session.username = "Viewer"; });

  it.each([
    { view: "board", kind: "issue", id: "issue-1", label: "Like Tooltip issue, 2 likes" },
    { view: "thread", kind: "issue", id: "issue-1", label: "Like issue, 2 likes" },
    { view: "thread", kind: "comment", id: "comment-1", label: "Like reply by Author, 1 likes" },
  ])("shows $kind liker names in the $view view", async ({ view, kind, id, label }) => {
    const issue = { id: "issue-1", user_username: "Author", title: "Tooltip issue", content: "Hover over a like button.", status: "open", created_at: CREATED_AT, updated_at: CREATED_AT, likes_count: 2, reply_count: 1 };
    const comment = { id: "comment-1", issue_id: issue.id, user_username: "Author", content: "Hover over this reply's like button.", created_at: CREATED_AT, likes_count: 1 };
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input), "http://localhost");
      if (url.searchParams.get("action") === "likes") return jsonResponse({ items: [{ id: "like-1", username: "Liker" }], hasMore: false });
      return jsonResponse({ configured: true, writable: true, items: [issue], issue, comments: [comment] });
    });
    vi.stubGlobal("fetch", fetchMock);
    if (view === "board") renderBoard();
    else render(<IssueDetailWorkspace id={issue.id} />);
    fireEvent.mouseEnter(await screen.findByRole("button", { name: label }));
    await waitFor(() => expect(screen.getByRole("tooltip")).toHaveTextContent("Liker"));
    const request = fetchMock.mock.calls.map(([url]) => new URL(String(url), "http://localhost")).find((url) => url.searchParams.get("action") === "likes");
    expect(request?.searchParams.get("kind")).toBe(kind);
    expect(request?.searchParams.get("id")).toBe(id);
  });
});

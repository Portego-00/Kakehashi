import fetchMock from "jest-fetch-mock";
import { getBunproLearnIndex, getBunproLearnQuiz, getBunproQueue, getBunproReviewableDetails } from "../bunproApi";

beforeEach(() => fetchMock.resetMocks());

it("starts the selected lesson quiz using the working web app's object payload", async () => {
  const quiz = { review_session_id: 42, pending_attempt: [{ data: { id: "10", type: "review" } }], pending_wrapup: [] };
  const expected = { deck_id: 1, reviewables: [{ reviewable_id: 20, reviewable_type: "grammar_point" }, { reviewable_id: 21, reviewable_type: "vocab" }] };
  fetchMock.mockResponse(async request => new URL(request.url).pathname === "/api/frontend/learn/quiz" && request.method === "POST" && JSON.stringify(JSON.parse(await request.text())) === JSON.stringify(expected)
    ? JSON.stringify(quiz) : { status: 500, body: "{}" });
  await expect(getBunproLearnQuiz({ deckId: 1, reviewables: [["GrammarPoint", 20], ["Vocab", 21]], apiToken: "fixture-key" })).resolves.toEqual(quiz);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(expected);
});

it("loads a lesson deck with the same query and authentication as web", async () => {
  fetchMock.mockResponseOnce(JSON.stringify({ content: [] }));
  await getBunproLearnIndex({ deckId: 1, apiToken: "fixture-key" });
  const url = new URL(String(fetchMock.mock.calls[0][0]));
  expect(url.pathname).toBe("/api/frontend/learn");
  expect(url.searchParams.get("deck_id")).toBe("1");
  expect(url.searchParams.get("dangerously_authenticate_using_api_token")).toBe("true");
});

it("reports malformed learn responses instead of declaring the deck finished", async () => {
  fetchMock.mockResponseOnce("{}");
  await expect(getBunproLearnIndex({ deckId: 1, apiToken: "fixture-key" })).rejects.toMatchObject({ status: 502 });
});

it("keeps a grammar slug with a slash in one path segment, including the 404 fallback", async () => {
  const slug = "だ/です";
  fetchMock.mockResponseOnce("{}", { status: 404 });
  fetchMock.mockResponseOnce(JSON.stringify({ data: { id: "10" } }));
  await getBunproReviewableDetails({ kind: "grammar", slug, apiToken: "fixture-key" });
  expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
    `/api/frontend/reviewables/grammar_point/${encodeURIComponent(slug)}`,
    `/api/frontend/reviewables/grammar/${encodeURIComponent(slug)}`,
  ]);
});

it("does not repeat a rejected details request against the legacy endpoint", async () => {
  fetchMock.mockResponseOnce("{}", { status: 403 });
  await expect(getBunproReviewableDetails({ kind: "grammar", slug: "です", apiToken: "fixture-key" })).rejects.toMatchObject({ status: 403 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("reports a missing lesson queue and accepts an empty one", async () => {
  fetchMock.mockResponseOnce("{}");
  fetchMock.mockResponseOnce(JSON.stringify({ data: [] }));
  await expect(getBunproQueue({ apiToken: "fixture-key" })).rejects.toMatchObject({ status: 502 });
  await expect(getBunproQueue({ apiToken: "fixture-key" })).resolves.toEqual({ data: [] });
});

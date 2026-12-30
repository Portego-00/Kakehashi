import * as SecureStore from "expo-secure-store";
import fetchMock from "jest-fetch-mock";
import { updateBunproReview, getBunproCoverage, saveBunproCoverage } from "../bunproApi";
import type { BunproReviewUpdateRequest } from "../../types/bunpro";

jest.mock("../store", () => ({
  useAuthStore: { getState: () => ({ isAuthenticated: true, userData: { username: "Learner", id: "123" } }) },
}));

const payload: BunproReviewUpdateRequest = {
  review_session_id: 3,
  correct: true,
  fsrs_input: null,
  loaded_review_ids: [10],
  loaded_ghost_review_ids: [10, 14273034],
  loaded_self_study_review_ids: [10],
  deck_id: null,
  only_review: "GrammarPoint",
};

beforeEach(() => fetchMock.resetMocks());

it.each([
  { reviewType: "review" as const, path: "/api/frontend/reviews/14273034/update" },
  { reviewType: "ghost_review" as const, path: "/api/frontend/ghost_reviews/14273034/update" },
  { reviewType: "self_study_review" as const, path: "/api/frontend/self_study_reviews/14273034/update" },
])("saves a $reviewType through its own endpoint with every category's loaded IDs", async ({ reviewType, path }) => {
  const queue = { review_session_id: 3, pending_attempt: [], pending_wrapup: [] };
  fetchMock.mockResponse(async request => new URL(request.url).pathname === path
    ? JSON.stringify(queue)
    : { status: 500, body: "{}" });

  await expect(updateBunproReview({ reviewId: "14273034", reviewType, payload, apiToken: "fixture-key" })).resolves.toEqual(queue);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(payload);
});

it("rejects unsupported review categories without submitting a normal review", async () => {
  fetchMock.mockResponseOnce("{}");
  // @ts-expect-error Reject invalid runtime values from untyped callers too.
  await expect(updateBunproReview({ reviewId: 10, reviewType: "unsupported", payload, apiToken: "fixture-key" })).rejects.toMatchObject({ status: 400 });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("keeps legacy submissions on the normal endpoint and preserves null pagination", async () => {
  fetchMock.mockResponseOnce("{}");
  await updateBunproReview({ reviewId: 10, payload: { ...payload, loaded_review_ids: null, loaded_ghost_review_ids: null, loaded_self_study_review_ids: null }, apiToken: "fixture-key" });
  expect(new URL(String(fetchMock.mock.calls[0][0])).pathname).toBe("/api/frontend/reviews/10/update");
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ loaded_review_ids: null, loaded_ghost_review_ids: null, loaded_self_study_review_ids: null });
});

it.each([401, 403, 500])("reports a ghost submission failure (%s) without retrying the grade", async status => {
  fetchMock.mockResponseOnce("{}", { status });
  await expect(updateBunproReview({ reviewId: 10, reviewType: "ghost_review", payload, apiToken: "fixture-key" })).rejects.toMatchObject({ status });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("hydrates coverage and saves knowledge grades through the same endpoints as web", async () => {
  const token = jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue("fixture-key");
  fetchMock.mockResponseOnce(JSON.stringify({ data: [] }));
  await getBunproCoverage([1, 1, 2]);
  expect(new URL(String(fetchMock.mock.calls[0][0])).pathname).toBe("/api/frontend/reviews/hydrate_reviewables");
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ reviewables: [["Vocab", 1], ["Vocab", 2]] });
  fetchMock.mockResponseOnce("{}");
  await saveBunproCoverage([1, 2], 12, 5);
  expect(fetchMock.mock.calls[1][1]?.method).toBe("PATCH");
  expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ action_type: "mark_known", deck_id: 5, reviewables: [["Vocab", 1], ["Vocab", 2]] });
  token.mockRestore();
});

const grammarGrade = {
  reviewId: "10", reviewableId: 20, reviewableKind: "grammar" as const, payload, apiToken: "fixture-key",
};
const nextPage = { pending_attempt: [{ data: { id: "11" } }], total_pending_attempt_count: 1 };
const saved = { id: 10, type: "review", attributes: { streak: 4, next_review: "2026-10-10T12:00:00Z" } };

it.each([
  { kind: "grammar" as const, upstream: "GrammarPoint", correct: true },
  { kind: "vocab" as const, upstream: "Vocab", correct: false },
])("hydrates the saved $kind review without dropping the returned queue", async ({ kind, upstream, correct }) => {
  const grade = { ...payload, correct, only_review: null };
  fetchMock.mockResponseOnce(JSON.stringify(nextPage));
  fetchMock.mockResponseOnce(JSON.stringify({ data: [
    { ...saved, id: "99" }, { ...saved, type: "ghost_review" }, saved,
  ] }));

  const response = await updateBunproReview({ ...grammarGrade, reviewableKind: kind, payload: grade });

  expect(response).toEqual({ ...nextPage, updated_review: saved });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(grade);
  const [url, options] = fetchMock.mock.calls[1];
  expect(new URL(String(url)).pathname).toBe("/api/frontend/reviews/hydrate_reviewables");
  expect(options).toMatchObject({ method: "POST", headers: { Authorization: "Bearer fixture-key" } });
  expect(JSON.parse(String(options?.body))).toEqual({ reviewables: [[upstream, 20]] });
});

it.each(["ghost_review", "self_study_review"] as const)("never fetches a regular stage for a %s", async reviewType => {
  fetchMock.mockResponseOnce(JSON.stringify(nextPage));
  await expect(updateBunproReview({ ...grammarGrade, reviewType })).resolves.toEqual(nextPage);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("uses the supplied stage without an extra network request", async () => {
  fetchMock.mockResponseOnce(JSON.stringify({ updated_review: saved }));
  await expect(updateBunproReview(grammarGrade)).resolves.toEqual({ updated_review: saved });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("uses the same saved key for both calls even if credentials change mid-save", async () => {
  const token = jest.mocked(SecureStore.getItemAsync);
  token.mockClear();
  token.mockResolvedValueOnce("original-key");
  fetchMock.mockResponseOnce("null");
  fetchMock.mockResponseOnce(JSON.stringify({ data: [saved] }));
  await expect(updateBunproReview({ ...grammarGrade, apiToken: undefined })).resolves.toEqual({ updated_review: saved });
  expect(token).toHaveBeenCalledTimes(1);
  for (const [, request] of fetchMock.mock.calls) {
    expect(request?.headers).toMatchObject({ Authorization: "Bearer original-key" });
  }
});

it("does not mistake a successful empty grade response for a failed save", async () => {
  fetchMock.mockResponseOnce("", { status: 204 });
  fetchMock.mockResponseOnce(JSON.stringify({ data: [saved] }));
  await expect(updateBunproReview(grammarGrade)).resolves.toEqual({ updated_review: saved });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it.each([
  { body: "{}", status: 503 },
  { body: "null", status: 200 },
  { body: JSON.stringify({ data: [{ ...saved, id: "99" }, { ...saved, attributes: null }] }), status: 200 },
])("keeps the successful grade when the stage lookup returns $body ($status)", async ({ body, status }) => {
  fetchMock.mockResponseOnce(JSON.stringify(nextPage));
  fetchMock.mockResponseOnce(body, { status });
  await expect(updateBunproReview(grammarGrade)).resolves.toEqual(nextPage);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("does not retry or hydrate rejected normal grades", async () => {
  fetchMock.mockResponseOnce("{}", { status: 503 });
  await expect(updateBunproReview(grammarGrade)).rejects.toMatchObject({ status: 503 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("rejects malformed review IDs before sending the grade", async () => {
  fetchMock.mockResponseOnce("{}");
  await expect(updateBunproReview({ ...grammarGrade, reviewId: "review:10" })).rejects.toMatchObject({ status: 400 });
  expect(fetchMock).not.toHaveBeenCalled();
});

function stallNextRequest() {
  fetchMock.mockImplementationOnce((_, options) => new Promise((_, reject) => {
    options?.signal?.addEventListener("abort", () => reject(new Error("Aborted")));
  }));
}

it("returns a timeout without retrying an unconfirmed grade", async () => {
  jest.useFakeTimers();
  try {
    stallNextRequest();
    const failure = expect(updateBunproReview(grammarGrade)).rejects.toMatchObject({ status: 408 });
    await jest.advanceTimersByTimeAsync(20_000);
    await failure;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it("limits the optional lookup to three seconds without resubmitting the grade", async () => {
  jest.useFakeTimers();
  try {
    fetchMock.mockResponseOnce(JSON.stringify(nextPage));
    stallNextRequest();
    const response = updateBunproReview(grammarGrade);
    await jest.advanceTimersByTimeAsync(3000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]?.signal?.aborted).toBe(true);
    await expect(response).resolves.toEqual(nextPage);
  } finally {
    jest.useRealTimers();
  }
});

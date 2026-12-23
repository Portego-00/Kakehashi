import * as SecureStore from "expo-secure-store";
import { bunproStage } from "./bunpro-progression";
import { bunproAnalyticsResources, type BunproAnalyticsData, type BunproAnalyticsResource } from "./bunproAnalytics";
import {
  BunproBaseStatsResponse,
  BunproDashboardPayload,
  BunproDueResponse,
  BunproForecastDailyResponse,
  BunproForecastHourlyResponse,
  BunproJlptProgressMixedResponse,
  BunproJsonApiResource,
  BunproQueueResponse,
  BunproReviewableDetailsResponse,
  BunproReviewableKind,
  BunproGrammarPointAttributes,
  BunproLearnIndexResponse,
  BunproLearnReviewableTuple,
  BunproReviewOnlyFilter,
  BunproReviewQuizIndexResponse,
  BunproReviewType,
  BunproReviewUpdateRequest,
  BunproReviewUpdateResponse,
  BunproVocabAttributes,
  BunproReviewablesSearchRequest,
  BunproReviewablesSearchResponse,
  BunproReviewActivityResponse,
  BunproSrsOverviewResponse,
  BunproUserResponse,
} from "../types/bunpro";

const BUNPRO_FRONTEND_API_BASE_URL = "https://api.bunpro.jp/api/frontend";
const BUNPRO_API_TOKEN_STORAGE_KEY = "bunpro_frontend_api_token";
const BUNPRO_AUTH_QUERY_FLAG = "dangerously_authenticate_using_api_token";
const BUNPRO_AUTH_QUERY_FLAG_VALUE = "true";
const REQUEST_TIMEOUT_MS = 20_000;
const STAGE_LOOKUP_TIMEOUT_MS = 3_000;

type BunproRequestQueryValue = string | number | boolean | null | undefined;
type BunproRequestBody = unknown;

export class BunproApiError extends Error {
  status: number;
  code: string | null;

  constructor(message: string, status: number, code?: string | null) {
    super(message);
    this.name = "BunproApiError";
    this.status = status;
    this.code = code ?? null;
  }
}

function normalizeBunproApiToken(rawValue: string | null | undefined): string | null {
  if (typeof rawValue !== "string") {
    return null;
  }
  const normalizedValue = rawValue.trim();
  return normalizedValue.length > 0 ? normalizedValue : null;
}

function buildBunproUrl(
  endpoint: string,
  query: Record<string, BunproRequestQueryValue> = {}
): string {
  const normalizedPath = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = new URL(`${BUNPRO_FRONTEND_API_BASE_URL}${normalizedPath}`);

  Object.entries(query).forEach(([key, value]) => {
    if (value === null || value === undefined) {
      return;
    }
    url.searchParams.set(key, String(value));
  });

  url.searchParams.set(BUNPRO_AUTH_QUERY_FLAG, BUNPRO_AUTH_QUERY_FLAG_VALUE);
  return url.toString();
}

export async function getStoredBunproApiToken(): Promise<string | null> {
  try {
    const storedToken = await SecureStore.getItemAsync(BUNPRO_API_TOKEN_STORAGE_KEY);
    return normalizeBunproApiToken(storedToken);
  } catch {
    return null;
  }
}

export async function getActiveBunproApiToken(): Promise<string | null> {
  return getStoredBunproApiToken();
}

async function requireBunproApiToken(token?: string | null): Promise<string> {
  const apiToken = normalizeBunproApiToken(token) ?? (await getActiveBunproApiToken());
  if (!apiToken) {
    throw new BunproApiError("Bunpro API token is missing.", 403, "missing_token");
  }
  return apiToken;
}

export async function saveBunproApiToken(apiToken: string): Promise<void> {
  const normalizedToken = normalizeBunproApiToken(apiToken);
  if (!normalizedToken) {
    throw new Error("Bunpro API token cannot be empty.");
  }

  await SecureStore.setItemAsync(BUNPRO_API_TOKEN_STORAGE_KEY, normalizedToken);
}

export async function clearBunproApiToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(BUNPRO_API_TOKEN_STORAGE_KEY);
  } catch {
    // Best effort only.
  }
}

async function parseBunproErrorPayload(
  response: Response
): Promise<{ message: string; code: string | null }> {
  try {
    const payload = (await response.json()) as Record<string, unknown>;
    const messageCandidate =
      typeof payload.message === "string"
        ? payload.message
        : typeof payload.error === "string"
          ? payload.error
          : null;
    const codeCandidate = payload.code;

    return {
      message: messageCandidate ?? `Bunpro request failed (${response.status}).`,
      code: typeof codeCandidate === "string" ? codeCandidate : null,
    };
  } catch {
    return {
      message: `Bunpro request failed (${response.status}).`,
      code: null,
    };
  }
}

async function bunproRequest<TResponse>(
  endpoint: string,
  options?: {
    apiToken?: string | null;
    query?: Record<string, BunproRequestQueryValue>;
    method?: "GET" | "POST" | "PATCH";
    body?: BunproRequestBody;
    signal?: AbortSignal;
    timeoutMs?: number;
    noContent?: TResponse;
  }
): Promise<TResponse> {
  const apiToken = await requireBunproApiToken(options?.apiToken);
  const url = buildBunproUrl(endpoint, options?.query);
  const method = options?.method ?? "GET";
  const hasBody = method !== "GET" && options?.body !== undefined;
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options?.signal?.aborted) abort();
  else options?.signal?.addEventListener("abort", abort, { once: true });
  const deadline = setTimeout(abort, options?.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiToken}`,
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
      },
      ...(hasBody ? { body: JSON.stringify(options?.body ?? null) } : {}),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorPayload = await parseBunproErrorPayload(response);
      throw new BunproApiError(errorPayload.message, response.status, errorPayload.code);
    }

    if (response.status === 204 && options?.noContent !== undefined) return options.noContent;
    return (await response.json()) as TResponse;
  } catch (error) {
    if (controller.signal.aborted && !options?.signal?.aborted) {
      throw new BunproApiError("Bunpro took too long to respond.", 408, "timeout");
    }
    throw error;
  } finally {
    clearTimeout(deadline);
    options?.signal?.removeEventListener("abort", abort);
  }
}

export async function getBunproUser(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproUserResponse> {
  return bunproRequest<BunproUserResponse>("/user", options);
}

export async function getBunproBaseStats(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproBaseStatsResponse> {
  return bunproRequest<BunproBaseStatsResponse>("/user_stats/base_stats", options);
}

export async function getBunproJlptProgressMixed(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproJlptProgressMixedResponse> {
  return bunproRequest<BunproJlptProgressMixedResponse>(
    "/user_stats/jlpt_progress_mixed",
    options
  );
}

export async function getBunproForecastDaily(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproForecastDailyResponse> {
  return bunproRequest<BunproForecastDailyResponse>("/user_stats/forecast_daily", options);
}

export async function getBunproForecastHourly(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproForecastHourlyResponse> {
  return bunproRequest<BunproForecastHourlyResponse>("/user_stats/forecast_hourly", options);
}

export async function getBunproSrsLevelOverview(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproSrsOverviewResponse> {
  return bunproRequest<BunproSrsOverviewResponse>(
    "/user_stats/srs_level_overview",
    options
  );
}

export async function getBunproReviewActivity(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproReviewActivityResponse> {
  return bunproRequest<BunproReviewActivityResponse>("/user_stats/activity_daily", options);
}

export async function getBunproAnalytics(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproAnalyticsData> {
  const keys = Object.keys(bunproAnalyticsResources) as BunproAnalyticsResource[];
  const results = await Promise.allSettled(keys.map(async key => {
    const resource = bunproAnalyticsResources[key];
    return resource.schema.parse(await bunproRequest(resource.path, options));
  }));
  const authError = results.find(result => result.status === "rejected" && result.reason instanceof BunproApiError && [401, 403].includes(result.reason.status));
  if (authError?.status === "rejected") throw authError.reason;
  if (options?.signal?.aborted) throw new Error("Bunpro request cancelled.");
  if (results.every(result => result.status === "rejected")) throw new BunproApiError("Bunpro analytics could not be loaded. Please try again.", 503);
  return {
    ...Object.fromEntries(keys.map((key, index) => [key, results[index].status === "fulfilled" ? results[index].value : null])),
    unavailable: keys.filter((_, index) => results[index].status === "rejected"),
  } as BunproAnalyticsData;
}

export async function getBunproDue(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproDueResponse> {
  return bunproRequest<BunproDueResponse>("/user/due", options);
}

export async function getBunproQueue(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproQueueResponse> {
  const response = await bunproRequest<BunproQueueResponse>("/user/queue", options);
  if (!Array.isArray(response?.data)) {
    throw new BunproApiError("Bunpro did not return a lesson queue. Please try again.", 502);
  }
  return response;
}

export async function getBunproLearnIndex(options?: {
  deckId?: number | null;
  grammarPointIds?: number[];
  vocabIds?: number[];
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproLearnIndexResponse> {
  const grammarPointIds = options?.grammarPointIds?.filter(Number.isFinite) ?? [];
  const vocabIds = options?.vocabIds?.filter(Number.isFinite) ?? [];

  const response = await bunproRequest<BunproLearnIndexResponse>("/learn", {
    apiToken: options?.apiToken,
    signal: options?.signal,
    query: {
      deck_id: options?.deckId ?? undefined,
      grammar_points:
        grammarPointIds.length > 0 ? JSON.stringify(grammarPointIds) : undefined,
      vocabs: vocabIds.length > 0 ? JSON.stringify(vocabIds) : undefined,
    },
  });
  if (!Array.isArray(response?.content)) {
    throw new BunproApiError("Bunpro did not return this lesson deck. Please try again.", 502);
  }
  return response;
}

export async function getBunproLearnQuiz(options: {
  deckId?: number | null;
  reviewables: BunproLearnReviewableTuple[];
  isOnboarding?: boolean;
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproReviewQuizIndexResponse> {
  return bunproRequest<BunproReviewQuizIndexResponse>("/learn/quiz", {
    apiToken: options.apiToken,
    signal: options.signal,
    method: "POST",
    body: {
      deck_id: options.deckId ?? null,
      // Lesson quizzes use objects; hydration and bulk-action APIs use tuples.
      reviewables: options.reviewables.map(([type, id]) => ({
        reviewable_id: id,
        reviewable_type: type === "GrammarPoint" ? "grammar_point" : "vocab",
      })),
      ...(options.isOnboarding ? { is_onboarding: true } : {}),
    },
  });
}

export async function getBunproReviewQuizIndex(options?: {
  onlyReview?: BunproReviewOnlyFilter;
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproReviewQuizIndexResponse> {
  return bunproRequest<BunproReviewQuizIndexResponse>("/reviews/quiz_index", {
    apiToken: options?.apiToken,
    signal: options?.signal,
    query:
      options?.onlyReview && options.onlyReview.length > 0
        ? {
            only_review: options.onlyReview,
          }
        : undefined,
  });
}

export async function updateBunproReview(options: {
  reviewId: string | number;
  reviewType?: BunproReviewType;
  reviewableId?: number;
  reviewableKind?: BunproReviewableKind;
  payload: BunproReviewUpdateRequest;
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproReviewUpdateResponse> {
  const reviewId = String(options.reviewId).trim();
  if (reviewId.length === 0) {
    throw new BunproApiError("Review ID is missing.", 400, "missing_review_id");
  }
  if (!/^\d+$/.test(reviewId)) {
    throw new BunproApiError("Review ID is invalid.", 400, "invalid_review_id");
  }

  // Bunpro's client at https://bunpro.jp/reviews submits each review category separately.
  const reviewType = options.reviewType ?? "review";
  if (!["review", "ghost_review", "self_study_review"].includes(reviewType)) {
    throw new BunproApiError("Review type is invalid.", 400, "invalid_review_type");
  }
  const collection = reviewType === "ghost_review" ? "ghost_reviews"
    : reviewType === "self_study_review" ? "self_study_reviews" : "reviews";

  const apiToken = await requireBunproApiToken(options.apiToken);
  const result = await bunproRequest<BunproReviewUpdateResponse>(
    `/${collection}/${reviewId}/update`,
    {
      apiToken,
      signal: options.signal,
      method: "POST",
      body: options.payload,
      noContent: {},
    }
  );

  // Bunpro can send only the next queue. Match web by reading the saved stage
  // with the same account, without predicting SRS changes from the grade.
  const { reviewableId, reviewableKind } = options;
  if (
    reviewType !== "review" || !reviewableKind || reviewableId === undefined ||
    !Number.isSafeInteger(reviewableId) || reviewableId < 1 ||
    options.signal?.aborted || bunproStage(result).label
  ) return result;

  try {
    const hydrated = await bunproRequest<{ data: BunproJsonApiResource[] }>(
      "/reviews/hydrate_reviewables",
      {
        apiToken,
        signal: options.signal,
        method: "POST",
        timeoutMs: STAGE_LOOKUP_TIMEOUT_MS,
        body: { reviewables: [[reviewableKind === "grammar" ? "GrammarPoint" : "Vocab", reviewableId]] },
      }
    );
    if (!Array.isArray(hydrated?.data)) return result;
    const saved = hydrated.data.find(item =>
      item?.type === "review" && String(item.id) === reviewId &&
      item.attributes && typeof item.attributes === "object" && !Array.isArray(item.attributes)
    );
    if (saved) return { ...result, updated_review: saved };
  } catch {
    // The grade succeeded. A missing stage must never trigger a second submission.
  }
  return result;
}

export async function searchBunproReviewables(options: {
  query: string;
  apiToken?: string | null;
  signal?: AbortSignal;
  includeReviews?: boolean;
  includeBookmarks?: boolean;
  includeNotes?: boolean;
  onlyBookmarks?: boolean;
  isSearchingGrammar?: boolean;
  isSearchingVocab?: boolean;
}): Promise<BunproReviewablesSearchResponse> {
  const trimmedQuery = options.query.trim();
  if (trimmedQuery.length === 0) {
    throw new BunproApiError("Search query cannot be empty.", 400, "empty_query");
  }

  const payload: BunproReviewablesSearchRequest = {
    query: trimmedQuery,
    options: {
      include_reviews: options.includeReviews ?? true,
      include_bookmarks: options.includeBookmarks ?? true,
      include_notes: options.includeNotes ?? true,
      only_bookmarks: options.onlyBookmarks ?? false,
    },
    is_searching_grammar: options.isSearchingGrammar ?? true,
    is_searching_vocab: options.isSearchingVocab ?? true,
  };

  return bunproRequest<BunproReviewablesSearchResponse>(
    "/search/reviewables_v1_1",
    {
      apiToken: options.apiToken,
      signal: options.signal,
      method: "POST",
      body: payload,
    }
  );
}

export async function getBunproReviewableDetails(options: {
  kind: BunproReviewableKind;
  slug: string;
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<
  BunproReviewableDetailsResponse<
    BunproVocabAttributes | BunproGrammarPointAttributes
  >
> {
  const normalizedSlug = options.slug.trim();
  if (normalizedSlug.length === 0) {
    throw new BunproApiError("Reviewable slug is missing.", 400, "missing_slug");
  }

  const encodedSlug = encodeURIComponent(normalizedSlug);
  const endpoints =
    options.kind === "vocab"
      ? [`/reviewables/vocab/${encodedSlug}`]
      : [
          `/reviewables/grammar_point/${encodedSlug}`,
          `/reviewables/grammar/${encodedSlug}`,
        ];

  let lastError: unknown = null;

  for (const endpoint of endpoints) {
    try {
      return await bunproRequest<
        BunproReviewableDetailsResponse<
          BunproVocabAttributes | BunproGrammarPointAttributes
        >
      >(endpoint, {
        apiToken: options.apiToken,
        signal: options.signal,
      });
    } catch (error) {
      lastError = error;
      if (error instanceof BunproApiError && error.status === 404) {
        continue;
      }
      throw error;
    }
  }

  if (lastError instanceof BunproApiError) {
    throw lastError;
  }
  throw new BunproApiError(
    "Unable to load Bunpro reviewable details.",
    404,
    "not_found"
  );
}

export async function validateBunproApiToken(apiToken: string): Promise<boolean> {
  const normalizedToken = normalizeBunproApiToken(apiToken);
  if (!normalizedToken) {
    return false;
  }

  try {
    await getBunproUser({ apiToken: normalizedToken });
    return true;
  } catch {
    return false;
  }
}

export async function getBunproDashboard(options?: {
  apiToken?: string | null;
  signal?: AbortSignal;
}): Promise<BunproDashboardPayload> {
  const [
    user,
    baseStats,
    jlptProgressMixed,
    forecastDaily,
    forecastHourly,
    srsLevelOverview,
    reviewActivity,
    due,
    queue,
  ] =
    await Promise.all([
      getBunproUser(options),
      getBunproBaseStats(options),
      getBunproJlptProgressMixed(options),
      getBunproForecastDaily(options),
      getBunproForecastHourly(options),
      getBunproSrsLevelOverview(options),
      getBunproReviewActivity(options),
      getBunproDue(options),
      getBunproQueue(options),
    ]);

  return {
    user,
    baseStats,
    jlptProgressMixed,
    forecastDaily,
    forecastHourly,
    srsLevelOverview,
    reviewActivity,
    due,
    queue,
  };
}


export async function getBunproCoverage(ids: number[], signal?: AbortSignal) {
  const valid = [...new Set(ids)].filter(id => Number.isInteger(id) && id > 0);
  if (!valid.length || valid.length > 500) throw new BunproApiError("Invalid vocabulary selection.", 400);
  const response = await bunproRequest<{ data: BunproJsonApiResource[] }>("/reviews/hydrate_reviewables", {
    method: "POST", signal, body: { reviewables: valid.map(id => ["Vocab", id]) },
  });
  if (!Array.isArray(response.data)) throw new BunproApiError("Vocabulary progress is unavailable.", 502);
  return response.data;
}

export async function saveBunproCoverage(ids: number[], streak: number, deckId?: number) {
  const valid = [...new Set(ids)].filter(id => Number.isInteger(id) && id > 0);
  if (!valid.length || valid.length > 500 || ![0, 4, 10, 12].includes(streak)) throw new BunproApiError("Invalid knowledge check.", 400);
  return bunproRequest("/reviews/update_via_action_type", { method: "PATCH", body: {
    action_type: streak === 12 ? "mark_known" : "set_streak",
    ...(streak === 12 ? { deck_id: deckId ?? null } : { new_streak: streak }),
    reviewables: valid.map(id => ["Vocab", id]),
  } });
}

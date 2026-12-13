"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { setDemoMode } from "@/features/demo/runtime";
import { setReviewRecordingAccount } from "@/features/progress/analytics-review-ledger";
import { pauseDashboardStartup, resetDashboardStarts } from "./dashboard-loads";
import { catalogScope } from "@/lib/wanikani/subject-catalog";
import { wkKeys } from "@/lib/wanikani/queries";
import { rateLimitDelay } from "@/lib/wanikani/retry";
import { WaniKaniApiError, resetWkRequestCooldown } from "@/lib/wanikani/client";
import type { WKUser } from "@/types/wanikani";

export type SessionStatus = "loading" | "authenticated" | "anonymous" | "unavailable" | "paused";
type SessionContextValue = {
  status: SessionStatus;
  user: WKUser | null;
  isDemo: boolean;
  error: string;
  signIn: (token: string) => Promise<WKUser>;
  startDemo: () => Promise<WKUser>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};
const SessionContext = createContext<SessionContextValue | null>(null);
const SESSION_EVENT_KEY = "kakehashi-web:session-change";
type SessionPayload = { user: WKUser; demo?: boolean };

async function readSession(): Promise<SessionPayload | null> {
  const response = await fetch("/api/session/wanikani", { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (response.status === 401) return null;
  const payload = await response.json();
  if (!response.ok) throw new WaniKaniApiError(payload?.error || "Could not read the current session.", response.status, payload?.code, rateLimitDelay(response.headers));
  return payload;
}

function notifySessionChange() {
  try { window.localStorage.setItem(SESSION_EVENT_KEY, crypto.randomUUID()); }
  catch { /* Cross-tab notification is best-effort when storage is unavailable. */ }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<WKUser | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [error, setError] = useState("");
  const identity = useRef("");
  const sessionChangedElsewhere = useRef(false);
  const recordingAccount = useRef<string | null>(null);
  const revision = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paused = useRef(false);
  const retryCount = useRef(0);
  const mutationsPending = useRef(0);
  const mutationQueue = useRef<Promise<unknown>>(Promise.resolve());

  const applySession = useCallback(async (next: SessionPayload | null, expectedRevision: number) => {
    if (expectedRevision !== revision.current) return;
    const demo = next?.demo === true;
    const scope = next && !demo ? catalogScope(next.user) : null;
    const nextIdentity = next ? `${demo ? "demo" : "account"}:${next.user.data.id ?? next.user.id}:${next.user.data.username}:${scope}` : "";
    if (identity.current !== nextIdentity) {
      resetWkRequestCooldown();
      setReviewRecordingAccount(null);
      setStatus("loading");
      await queryClient.cancelQueries();
      if (expectedRevision !== revision.current) return;
      queryClient.clear();
    }
    if (demo) {
      const [{ seedDemoLibrary }, { seedDemoStudy }] = await Promise.all([import("@/features/demo/media"), import("@/features/demo/study")]);
      if (expectedRevision !== revision.current) return;
      setDemoMode(true);
      seedDemoStudy();
      await seedDemoLibrary();
      if (expectedRevision !== revision.current) return;
    }
    setDemoMode(demo);
    // Bind disk reads to this QueryClient before mounting authenticated queries.
    queryClient.setQueryDefaults(wkKeys.subjects(""), { meta: { catalogScope: scope } });
    identity.current = nextIdentity;
    recordingAccount.current = next && !demo ? `account:${next.user.data.id ?? next.user.id ?? next.user.data.username}` : null;
    setReviewRecordingAccount(recordingAccount.current);
    setIsDemo(demo);
    setUser(next?.user ?? null);
    setStatus(next ? "authenticated" : "anonymous");
    setError("");
    retryCount.current = 0;
    sessionChangedElsewhere.current = false;
  }, [queryClient]);

  const refresh = useCallback(async function refreshSession() {
    if (mutationsPending.current) return;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    if (paused.current) {
      resetDashboardStarts();
      paused.current = false;
      setStatus("loading");
    }
    const requestRevision = ++revision.current;
    try {
      const next = await readSession();
      if (requestRevision === revision.current) await applySession(next, requestRevision);
    } catch (cause) {
      if (requestRevision !== revision.current) return;
      const limited = cause instanceof WaniKaniApiError && cause.status === 429;
      const backoff = Math.min(60_000, 5_000 * 2 ** Math.min(retryCount.current, 4));
      const requestedDelay = cause instanceof WaniKaniApiError ? cause.retryAfterMs ?? 5_000 : 5_000;
      const delay = retryCount.current === 0 ? requestedDelay : Math.max(requestedDelay, backoff);
      retryCount.current += 1;
      setError(identity.current && !sessionChangedElsewhere.current ? "" : limited
        ? `WaniKani’s rate limit is active. Retrying automatically in ${Math.ceil(delay / 1_000)} seconds.`
        : "WaniKani could not be reached. Retrying automatically shortly.");
      setStatus((current) => current === "authenticated" ? current : "unavailable");
      retryTimer.current = setTimeout(() => {
        if (requestRevision === revision.current) void refreshSession();
      }, delay);
    }
  }, [applySession]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (pauseDashboardStartup()) {
        paused.current = true;
        setStatus("paused");
        return;
      }
      void refresh();
    }, 0);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SESSION_EVENT_KEY) return;
      sessionChangedElsewhere.current = true;
      setReviewRecordingAccount(null);
      setStatus("loading");
      void mutationQueue.current.catch(() => undefined).then(() => refresh());
    };
    window.addEventListener("storage", onStorage);
    return () => { revision.current += 1; window.clearTimeout(timer); if (retryTimer.current) clearTimeout(retryTimer.current); window.removeEventListener("storage", onStorage); };
  }, [refresh]);

  // Serialize cookie changes so a slow earlier response cannot undo a later sign-out.
  const mutateSession = useCallback((path: string, options: RequestInit, fallback: string, signingOut = false) => {
    if (retryTimer.current) clearTimeout(retryTimer.current);
    setReviewRecordingAccount(null);
    const expectedRevision = ++revision.current;
    mutationsPending.current += 1;
    const operation = mutationQueue.current.catch(() => undefined).then(async () => {
      const response = await fetch(path, options);
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || fallback);
      if (expectedRevision === revision.current) await applySession(signingOut ? null : payload, expectedRevision);
      notifySessionChange();
      return payload as SessionPayload;
    }).catch((error) => {
      if (expectedRevision === revision.current) setReviewRecordingAccount(recordingAccount.current);
      throw error;
    }).finally(() => { mutationsPending.current -= 1; });
    mutationQueue.current = operation;
    return operation;
  }, [applySession]);

  const signIn = useCallback(async (token: string) => {
    const payload = await mutateSession("/api/session/wanikani", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }, "That API token could not be verified.");
    return payload.user;
  }, [mutateSession]);

  const startDemo = useCallback(async () => {
    const payload = await mutateSession("/api/session/demo", { method: "POST" }, "The demo could not be opened. Please try again.");
    return payload.user;
  }, [mutateSession]);

  const signOut = useCallback(async () => {
    await mutateSession("/api/session/wanikani", { method: "DELETE" }, "Kakehashi could not sign out. Check your connection and try again.", true);
  }, [mutateSession]);

  const value = useMemo(() => ({ status, user, isDemo, error, signIn, startDemo, signOut, refresh }), [status, user, isDemo, error, signIn, startDemo, signOut, refresh]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

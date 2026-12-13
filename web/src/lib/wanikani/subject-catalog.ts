import type { Subject, WKUser } from "@/types/wanikani";
import { wkCollection } from "./client";
import { waniKaniUserId } from "./user-identity";

export const CATALOG_TTL = 24 * 60 * 60_000;
const FULL_SYNC_INTERVAL = 30 * CATALOG_TTL;
type Catalog = { scope: string; syncedAt: number; rebuiltAt: number; subjects: Subject[] };

export function catalogScope(user: WKUser | null) {
  const account = waniKaniUserId(user);
  const ceiling = user?.data.subscription?.max_level_granted;
  return account && ceiling ? JSON.stringify([account, ceiling]) : null;
}

// Keep one complete catalog on this browser. Never persist credentials, study
// progress, notes, or filtered results. Private browsing may disable storage.
async function snapshot(write?: Catalog): Promise<Catalog | undefined> {
  let db: IDBDatabase | undefined;
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("kakehashi-wk-subjects", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("catalog");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const tx = db.transaction("catalog", write ? "readwrite" : "readonly");
    const store = tx.objectStore("catalog");
    const read = write ? undefined : store.get("complete");
    if (write) store.put(write, "complete");
    return await new Promise<Catalog | undefined>((resolve, reject) => {
      tx.oncomplete = () => resolve(read?.result);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    return undefined;
  } finally {
    db?.close();
  }
}

function validSubject(subject: Subject) {
  return Number.isSafeInteger(subject?.id) && subject.id > 0 && !!subject.data &&
    Number.isFinite(Date.parse(subject.data_updated_at));
}

export async function loadSubjectCatalog(scope: string, signal: AbortSignal) {
  const cached = await snapshot();
  signal.throwIfAborted();
  const now = Date.now();
  const usable = cached?.scope === scope && cached.rebuiltAt <= cached.syncedAt &&
    cached.syncedAt <= now && now - cached.rebuiltAt < FULL_SYNC_INTERVAL &&
    Array.isArray(cached.subjects) && cached.subjects.length && cached.subjects.every(validSubject);
  if (usable && now - cached.syncedAt < CATALOG_TTL) return cached.subjects;

  let subjects: Subject[];
  if (usable) {
    // Use the provider's timestamps, not the browser clock. Overlap the last
    // second to preserve sub-millisecond changes, and merge hidden items too.
    const newest = cached.subjects.reduce((max, row) => Math.max(max, Date.parse(row.data_updated_at)), 0);
    const since = encodeURIComponent(new Date(newest - 1000).toISOString());
    const changes = await wkCollection<Subject>(`subjects?updated_after=${since}`, 30, { signal, fresh: true });
    const rows = new Map(cached.subjects.map(row => [row.id, row]));
    for (const subject of changes) rows.set(subject.id, subject);
    subjects = [...rows.values()];
  } else {
    subjects = await wkCollection<Subject>("subjects", 30, { signal, fresh: true });
  }
  signal.throwIfAborted();
  if (subjects.length && subjects.every(validSubject)) {
    await snapshot({ scope, subjects, syncedAt: now, rebuiltAt: usable ? cached.rebuiltAt : now });
  }
  return subjects;
}

import React, { useState } from "react";
import { Text, View, Alert } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { router } from "expo-router";
import { epubLibraryService } from "../../services/epubLibraryService";
import {
  getAnimeTranscriptPlaybackHistory,
  buildAnimeTranscriptSessionFromHistoryEntry,
} from "../../utils/animeTranscriptPlaybackHistory";
import { setAnimeTranscriptDevSession } from "../../utils/animeTranscriptDevSession";
import {
  formatTimestamp,
  isPickerCancellation,
} from "../../utils/animeTranscriptDevHelpers";
import { useAuthStore } from "../../utils/store";
import {
  importText,
  snippets,
  sample,
  bookText,
  type Part,
  type DocumentText,
} from "./libraryText";
import {
  Screen,
  Search,
  Caption,
  Heading,
  Card,
  Action,
  Chip,
  Group,
  Row,
  go,
  styles as s,
  useLoad,
  useColors,
} from "./ui";

const maxImport = 8 * 1024 * 1024;
type Entry = {
  title: string;
  file?: File;
  detail: string;
  read: () => Promise<Part[]>;
  open?: (part: Part) => void;
};
function folder(user: string) {
  return new Directory(Paths.document, "immersion-" + encodeURIComponent(user));
}
async function sources(user: string) {
  const dir = folder(user);
  const result: Entry[] = [];
  if (dir.exists) {
    for (const f of dir.list()) {
      if (!(f instanceof File) || !f.name.endsWith(".json")) continue;
      const read = async () => JSON.parse(await f.text()) as DocumentText;
      try {
        const doc = await read();
        result.push({
          title: doc.title,
          detail: doc.parts.length + " passages",
          file: f,
          read: async () => (await read()).parts,
        });
      } catch {
        result.push({
          title: "Unreadable import",
          detail: "Remove and reimport this file",
          file: f,
          read: async () => [],
        });
      }
    }
  }
  const [books, history] = await Promise.all([
    epubLibraryService.listBooks().catch(() => []),
    getAnimeTranscriptPlaybackHistory().catch(() => []),
  ]);
  for (const book of books) {
    result.push({
      title: book.title,
      detail: "EPUB",
      read: async () => {
        const stored = await epubLibraryService.getBook(book.id);
        if (stored?.html) return bookText(stored.html);
        if (stored?.htmlUri) {
          const file = new File(stored.htmlUri);
          if (file.exists && file.size <= 12 * 1024 * 1024)
            return bookText(await file.text());
        }
        return book.coverageSampleText
          ? [{ text: book.coverageSampleText, label: "Book preview" }]
          : [];
      },
      open: (part) =>
        router.push({
          pathname: "/epub-reader",
          params: { bookId: book.id, section: String(part.section ?? "") },
        }),
    });
  }
  for (const entry of history) {
    result.push({
      title: entry.title,
      detail: "Subtitles",
      read: async () =>
        entry.subtitleCues.map((c) => ({
          label: formatTimestamp(c.startTime),
          text: c.text,
          seconds: c.startTime,
        })),
      open: (part) => {
        setAnimeTranscriptDevSession(
          buildAnimeTranscriptSessionFromHistoryEntry(entry, {
            startAtSeconds: part.seconds,
          }),
        );
        router.push("/anime-transcript-dev-viewer");
      },
    });
  }
  return result;
}
const demo: Entry = {
  title: sample.title,
  detail: "Mokuro sample",
  read: async () => sample.parts,
};
async function searchDocs(entries: Entry[], q: string, signal: AbortSignal) {
  const matches: { entry: Entry; part: Part }[] = [];
  let skipped = 0,
    previews = 0;
  for (const entry of entries) {
    if (signal.aborted || matches.length >= 30) break;
    try {
      const parts = await entry.read();
      if (!parts.length) skipped++;
      if (parts[0]?.label === "Book preview") previews++;
      const found = q
        ? snippets(parts, q, 30 - matches.length)
        : parts.slice(0, 30).map((p) => ({ ...p, text: p.text.slice(0, 220) }));
      for (const part of found) matches.push({ entry, part });
    } catch {
      skipped++;
    }
  }
  return { matches, skipped, previews };
}
function Hits({ entries, q }: { entries: Entry[]; q: string }) {
  const c = useColors(),
    { data, status } = useLoad((signal) => searchDocs(entries, q, signal), q);
  return (
    <>
      {status}
      {data && (
        <>
          {!data.matches.length && (
            <Caption>No passages found. Try a shorter spelling.</Caption>
          )}
          {!!data.skipped && (
            <Caption>{data.skipped} files could not be read.</Caption>
          )}
          {!!data.previews && (
            <Caption>
              Only preview text was available for {data.previews} large or
              unavailable books.
            </Caption>
          )}
          {data.matches.map(({ entry, part }, i) => (
            <Card key={i}>
              <Caption>
                {entry.title} · {part.label}
              </Caption>
              <Text
                selectable
                style={{ fontSize: 19, lineHeight: 31, color: c.textColor }}
              >
                {part.text.split(q || "\u0000").map((t, j) => (
                  <React.Fragment key={j}>
                    {!!j && (
                      <Text
                        style={{
                          backgroundColor: c.wash,
                          color: c.ink,
                          fontWeight: "700",
                        }}
                      >
                        {q}
                      </Text>
                    )}
                    {t}
                  </React.Fragment>
                ))}
              </Text>
              {entry.open && (
                <Action outline onPress={() => entry.open?.(part)}>
                  {entry.detail === "EPUB"
                    ? "Open in reader"
                    : "Play from here"}
                </Action>
              )}
            </Card>
          ))}
          {data.matches.length === 30 && (
            <Caption>
              Showing the first 30 passages. Narrow your search for more
              specific results.
            </Caption>
          )}
        </>
      )}
    </>
  );
}
export function Library({ initial }: { initial: string }) {
  const user = String(useAuthStore((s) => s.userData?.id) ?? "");
  const [update, set] = useState(0),
    [q, search] = useState(initial),
    [only, select] = useState<Entry>(),
    [busy, working] = useState(false);
  const { data, status } = useLoad(
    () => sources(user),
    user + "#" + update,
    !!user,
  );
  async function pick() {
    working(true);
    try {
      const { result: file, canceled } = await File.pickFileAsync({});
      if (canceled) return;
      if (file.size > maxImport) throw new Error("This file exceeds 8 MB.");
      const doc = importText(file.name, await file.text());
      const dir = folder(user);
      dir.create({ idempotent: true, intermediates: true });
      const dest = new File(dir, Date.now() + ".json");
      dest.write(JSON.stringify(doc));
      search("");
      select(undefined);
      set((x) => x + 1);
    } catch (e) {
      if (!isPickerCancellation(e))
        Alert.alert(
          "Import failed",
          e instanceof Error &&
            /^(Choose|No readable|This file)/.test(e.message)
            ? e.message
            : "Choose a valid UTF-8 Mokuro or SRT file.",
        );
    } finally {
      working(false);
    }
  }
  function remove(entry: Entry) {
    Alert.alert(
      "Remove " + entry.title + "?",
      "This removes the imported text from this device. Your original file is unchanged.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            try {
              entry.file?.delete();
              select(undefined);
              set((x) => x + 1);
            } catch {
              Alert.alert("Couldn’t remove this import.");
            }
          },
        },
      ],
    );
  }
  return (
    <Screen
      title={only?.detail === "Mokuro sample" ? "Mokuro sample" : "My library"}
      scrollKey={(only?.title || "") + q}
    >
      {only && (
        <View style={s.wrap}>
          <Chip
            onPress={() => {
              select(undefined);
              search("");
            }}
          >
            ‹ All sources
          </Chip>
          <Caption>{only.title}</Caption>
        </View>
      )}
      <Search
        placeholder="Find Japanese text on this device"
        value={q}
        submit={search}
      />
      {only === demo && (
        <View style={s.wrap}>
          {["学校", "電車", "友達", "傘"].map((x) => (
            <Chip key={x} active={x === q} onPress={() => search(x)}>
              {x}
            </Chip>
          ))}
        </View>
      )}
      {!!q && (
        <Action outline onPress={() => go("word", q)}>
          {"Look up " + q + " offline"}
        </Action>
      )}
      {!only && (
        <>
          <Action
            icon="document-attach-outline"
            disabled={!user || busy}
            onPress={pick}
          >
            {busy ? "Importing…" : "Import Mokuro or SRT"}
          </Action>
          <Caption>
            Text only · Up to 8 MB. Imported text stays on this device. Search
            also includes saved EPUBs and subtitle history. Books over 12 MB use
            preview text.
          </Caption>
          {!user && <Caption>Sign in to access your local library.</Caption>}
          {status}
          <Group>
            <Row
              title="Try a Mokuro sample"
              icon="book-outline"
              detail="朝の電車  ·  3 pages"
              onPress={() => {
                select(demo);
                search("学校");
              }}
            />
          </Group>
        </>
      )}
      {only || (q && data) ? (
        <>
          <Heading>{q ? "Matching passages" : "Preview"}</Heading>
          <Hits
            key={only?.title ?? user + update}
            q={q}
            entries={only ? [only] : (data ?? [])}
          />
        </>
      ) : null}
      {!only && data && !!data.length && (
        <>
          <Heading>Your sources</Heading>
          <Group>
            {data.map((v, i) => (
              <Row
                key={i}
                title={v.title}
                detail={v.detail}
                onPress={() => select(v)}
              />
            ))}
          </Group>
        </>
      )}
      {only?.file && (
        <Action outline onPress={() => remove(only)}>
          Remove imported text
        </Action>
      )}
    </Screen>
  );
}

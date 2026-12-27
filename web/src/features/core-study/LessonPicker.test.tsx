import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Subject } from "@/types/wanikani";
import { LessonPicker } from "./LessonPicker";

function subject(id: number, object: Subject["object"], characters: string, meaning: string, level: number): Subject {
  return { id, object, url: "", data_updated_at: "", data: { level, created_at: "", slug: characters, document_url: "", hidden_at: null, characters, meanings: [{ meaning, primary: true, accepted_answer: true }], auxiliary_meanings: [], readings: [{ reading: "いち", primary: true, accepted_answer: true }] } };
}
const subjects = [subject(1, "radical", "一", "Ground", 1), subject(2, "kanji", "一", "One", 1), subject(3, "vocabulary", "一つ", "One thing", 2)];

describe("lesson picker", () => {
  it("remembers the level order and keeps selections when switching layouts and sorting", () => {
    const start = vi.fn();
    const items = [...subjects, subject(4, "kanji", "十", "Ten", 10)];
    const picker = <LessonPicker username="sort-test" subjects={items} limit={10} onStart={start} />;
    const levels = () => screen.getAllByRole("heading", { level: 2 }).map((node) => node.textContent);
    const { unmount } = render(picker);
    expect(levels()).toEqual(["Level 1", "Level 2", "Level 10"]);
    fireEvent.click(screen.getByRole("button", { name: "一: One" }));
    fireEvent.change(screen.getByLabelText("Level order"), { target: { value: "highest" } });
    expect(levels()).toEqual(["Level 10", "Level 2", "Level 1"]);
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    fireEvent.change(screen.getByLabelText("Subject type"), { target: { value: "kanji" } });
    expect(levels()).toEqual(["Level 10", "Level 1"]);
    fireEvent.click(screen.getByRole("button", { name: "Start 1 lesson" }));
    expect(start).toHaveBeenCalledWith([2]);
    unmount();

    render(picker);
    expect(levels()).toEqual(["Level 10", "Level 2", "Level 1"]);
    fireEvent.change(screen.getByLabelText("Level order"), { target: { value: "lowest" } });
    expect(levels()).toEqual(["Level 1", "Level 2", "Level 10"]);
  });

  it("still sorts for the current visit if the browser cannot save settings", () => {
    const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage unavailable");
    });
    try {
      render(<LessonPicker username="storage-test" subjects={subjects} limit={10} onStart={vi.fn()} />);
      fireEvent.change(screen.getByLabelText("Level order"), { target: { value: "highest" } });
      expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent("Level 2");
      expect(screen.getByRole("status")).toHaveTextContent("Couldn’t save the level order");
    } finally {
      save.mockRestore();
    }
  });

  it("shows vocabulary counts only on kanji in either layout and retains lesson selection", () => {
    const start = vi.fn();
    const zeroKanji = subject(4, "kanji", "二", "Two", 1);
    const items = [...subjects, zeroKanji];
    const { rerender } = render(<LessonPicker username="tester" subjects={items} limit={10} onStart={start} />);
    expect(screen.queryByText(/vocab$/)).not.toBeInTheDocument();
    const counts = new Map([[1, 9], [2, 3], [3, 8], [4, 0]]);
    rerender(<LessonPicker username="tester" subjects={items} limit={10} onStart={start} vocabularyUnlockCounts={counts} />);
    expect(screen.getByText("3 vocab")).toBeInTheDocument();
    expect(screen.getByText("0 vocab")).toBeInTheDocument();
    expect(screen.queryByText("9 vocab")).not.toBeInTheDocument();
    expect(screen.queryByText("8 vocab")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "一: One" })).toHaveAccessibleDescription("3 same-level vocabulary words depend on this kanji reaching Guru");
    fireEvent.click(screen.getByRole("button", { name: "一: One" }));
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(screen.getByText("3 vocab")).toBeInTheDocument();
    rerender(<LessonPicker username="tester" subjects={items} limit={10} onStart={start} />);
    expect(screen.queryByText("3 vocab")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start 1 lesson" }));
    expect(start).toHaveBeenCalledWith([2]);
  });

  it("keeps lesson selection usable when counts fail and offers a retry", () => {
    const retry = vi.fn();
    const start = vi.fn();
    render(<LessonPicker username="tester" subjects={subjects} limit={10} onStart={start} vocabularyUnlockStatus="error" onRetryVocabularyUnlockCounts={retry} />);
    expect(screen.getByRole("status")).toHaveTextContent("Vocabulary unlock counts could not load.");
    fireEvent.click(screen.getByRole("button", { name: "Retry counts" }));
    expect(retry).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "一: One" }));
    fireEvent.click(screen.getByRole("button", { name: "Start 1 lesson" }));
    expect(start).toHaveBeenCalledWith([2]);
  });

  it("keeps selections through search, type filters, and layout changes and starts only those lessons", () => {
    const start = vi.fn();
    render(<LessonPicker username="tester" subjects={subjects} limit={10} onStart={start} />);
    expect(screen.getByRole("button", { name: /^Start/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "一: Ground" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "いち" } });
    fireEvent.change(screen.getByLabelText("Subject type"), { target: { value: "vocabulary" } });
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(screen.queryByRole("button", { name: "一: Ground" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Select all" }));
    fireEvent.click(screen.getByRole("button", { name: "Start 2 lessons" }));
    expect(start).toHaveBeenCalledWith([1, 3]);
  });

  it("starts bulk selection at the highest level when the daily allowance cuts it short", () => {
    const start = vi.fn();
    render(<LessonPicker username="limit-test" subjects={subjects} limit={1} onStart={start} />);
    fireEvent.change(screen.getByLabelText("Level order"), { target: { value: "highest" } });
    fireEvent.click(screen.getByRole("button", { name: "Select all" }));
    fireEvent.click(screen.getByRole("button", { name: "Start 1 lesson" }));
    expect(start).toHaveBeenCalledWith([3]);
  });

  it("caps bulk selection at the daily allowance and lets selected lessons be deselected", () => {
    const start = vi.fn();
    render(<LessonPicker username="tester" subjects={subjects} limit={1} onStart={start} />);
    fireEvent.click(screen.getByRole("button", { name: "Select level 1" }));
    expect(screen.getByRole("button", { name: "一: Ground" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "一: One" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "一: Ground" }));
    fireEvent.click(screen.getByRole("button", { name: "一: One" }));
    fireEvent.click(screen.getByRole("button", { name: "Start 1 lesson" }));
    expect(start).toHaveBeenCalledWith([2]);
  });

  it("does not start a lesson that became unavailable while selecting", () => {
    const start = vi.fn();
    const { rerender } = render(<LessonPicker username="tester" subjects={subjects} limit={10} onStart={start} />);
    fireEvent.click(screen.getByRole("button", { name: "一: Ground" }));
    rerender(<LessonPicker username="tester" subjects={subjects.slice(1)} limit={10} onStart={start} />);
    expect(screen.getByRole("button", { name: /^Start/ })).toBeDisabled();
  });
});

it("can find and select a lesson by a previously learned radical", () => {
  const start = vi.fn();
  const rest = subject(4, "kanji", "休", "Rest", 4);
  rest.data.component_subject_ids = [5];
  render(<LessonPicker username="tester" subjects={[rest]} radicals={[subject(5, "radical", "木", "Tree", 1)]} limit={10} onStart={start} />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "tree" } });
  fireEvent.click(screen.getByTitle("木 Tree radical"));
  fireEvent.click(screen.getByRole("button", { name: "Start 1 lesson" }));
  expect(start).toHaveBeenCalledWith([4]);
});

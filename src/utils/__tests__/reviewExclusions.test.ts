import { excludedSubjectIds, filterExcludedReviews, isReviewExcluded, setReviewExcluded } from '../reviewExclusions';

describe('WaniKani vocabulary exclusions', () => {
  it('recognizes existing Tsurukame/Takashika markers in meaning notes', () => {
    expect(isReviewExcluded(null)).toBe(false);
    expect(isReviewExcluded('My mnemonic\n#tsurukameExclude')).toBe(true);
    expect(excludedSubjectIds([
      { data: { subject_id: 1, meaning_note: '#tsurukameExclude' } },
      { data: { subject_id: 2, meaning_note: 'Ordinary note' } },
      { data: { meaning_note: '#tsurukameExclude' } },
    ])).toEqual(new Set([1]));
  });
  it('preserves note formatting and makes repeated exclusions idempotent', () => {
    const original = '  **Mnemonic**\n![image](https://example.org/image.png)\n';
    const excluded = setReviewExcluded(original, true);
    expect(excluded).toBe(`${original}\n#tsurukameExclude`);
    expect(setReviewExcluded(excluded, true)).toBe(excluded);
    expect(setReviewExcluded(excluded, false)).toBe(`${original}\n`);
    expect(setReviewExcluded('#tsurukameExclude\n#tsurukameExclude', false)).toBe('\n');
  });
  it('filters vocabulary and kana vocabulary, retaining radicals and kanji', () => {
    const assignments = ['vocabulary', 'kana_vocabulary', 'kanji', 'radical'].map((subject_type, i) => ({
      id: i, data: { subject_id: i, subject_type },
    }));
    const excluded = new Set([0, 1, 2, 3]);
    expect(filterExcludedReviews(assignments, excluded).map(a => a.id)).toEqual([2, 3]);
    expect(filterExcludedReviews(assignments, excluded, false)).toBe(assignments);
    expect(assignments).toHaveLength(4);
  });
});

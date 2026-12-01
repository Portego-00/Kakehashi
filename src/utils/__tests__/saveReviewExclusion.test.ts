jest.mock('../api', () => ({
  getStudyMaterials: jest.fn(), createStudyMaterial: jest.fn(), updateStudyMaterial: jest.fn(),
}));
import { createStudyMaterial, getStudyMaterials, updateStudyMaterial } from '../api';
import { saveReviewExclusion } from '../saveReviewExclusion';
const read = getStudyMaterials as jest.Mock;
const create = createStudyMaterial as jest.Mock;
const update = updateStudyMaterial as jest.Mock;

beforeEach(() => jest.resetAllMocks());
it('reads a fresh note and changes only meaning_note', async () => {
  read.mockResolvedValue({ data: [{ id: 42, data: { subject_id: 7, meaning_note: 'Latest note', meaning_synonyms: ['seven'] } }] });
  await saveReviewExclusion('token', 7, true);
  expect(read).toHaveBeenCalledWith('token', { subject_ids: [7] }, { skipCache: true, allowOfflineFallback: false });
  expect(update).toHaveBeenCalledWith('token', 42, { meaning_note: 'Latest note\n#tsurukameExclude' });
  expect(create).not.toHaveBeenCalled();
});
it('does not write when fresh notes cannot be verified', async () => {
  read.mockRejectedValue(new Error('offline'));
  await expect(saveReviewExclusion('token', 7, true)).rejects.toThrow('offline');
  expect(update).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
});
it('creates a missing study material', async () => {
  read.mockResolvedValue({ data: [] });
  await saveReviewExclusion('token', 7, true);
  expect(create).toHaveBeenCalledWith('token', { subject_id: 7, meaning_note: '#tsurukameExclude' });
});
it('restores an item without removing its note or synonyms', async () => {
  read.mockResolvedValue({ data: [{ id: 42, data: { subject_id: 7, meaning_note: 'Keep me #tsurukameExclude' } }] });
  await saveReviewExclusion('token', 7, false);
  expect(update).toHaveBeenCalledWith('token', 42, { meaning_note: 'Keep me ' });
});
it('re-reads a concurrently created material before retrying', async () => {
  read.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [{ id: 43, data: { subject_id: 7, meaning_note: 'Concurrent note' } }] });
  create.mockRejectedValue(new Error('API error: 422'));
  await saveReviewExclusion('token', 7, true);
  expect(update).toHaveBeenCalledWith('token', 43, { meaning_note: 'Concurrent note\n#tsurukameExclude' });
});

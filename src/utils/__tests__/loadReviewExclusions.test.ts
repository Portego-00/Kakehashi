jest.mock('../api', () => ({ getStudyMaterials: jest.fn() }));
jest.mock('../cache', () => ({ getStudyMaterialsFromPermanentCache: jest.fn() }));
jest.mock('../store', () => ({ useSettingsStore: { getState: jest.fn() } }));
import { getStudyMaterials } from '../api';
import { getStudyMaterialsFromPermanentCache } from '../cache';
import { useSettingsStore } from '../store';
import { applyReviewExclusions } from '../loadReviewExclusions';
const assignments = [1, 2].map(subject_id => ({ data: { subject_id, subject_type: 'vocabulary' } }));
const materials = [{ data: { subject_id: 1, meaning_note: '#tsurukameExclude' } }];
beforeEach(() => {
  jest.resetAllMocks();
  (useSettingsStore.getState as jest.Mock).mockReturnValue({ honorReviewExclusions: true });
});
it('starts offline with complete cached notes and no network request', async () => {
  (getStudyMaterialsFromPermanentCache as jest.Mock).mockResolvedValue(materials);
  expect(await applyReviewExclusions('token', assignments)).toEqual([assignments[1]]);
  expect(getStudyMaterials).not.toHaveBeenCalled();
});
it('loads exclusions on first use before allowing marked items into the queue', async () => {
  (getStudyMaterialsFromPermanentCache as jest.Mock).mockResolvedValue(null);
  (getStudyMaterials as jest.Mock).mockResolvedValue({ data: materials });
  expect(await applyReviewExclusions('token', assignments)).toEqual([assignments[1]]);
});
it('does not silently ignore exclusions if the initial read fails', async () => {
  (getStudyMaterialsFromPermanentCache as jest.Mock).mockResolvedValue(null);
  (getStudyMaterials as jest.Mock).mockRejectedValue(new Error('offline'));
  await expect(applyReviewExclusions('token', assignments)).rejects.toThrow('offline');
});
it('refreshes markers for live queue reconciliation', async () => {
  (getStudyMaterials as jest.Mock).mockResolvedValue({ data: materials });
  expect(await applyReviewExclusions('token', assignments, true)).toEqual([assignments[1]]);
  expect(getStudyMaterials).toHaveBeenCalledWith('token', {}, { skipCache: true });
});
it('opt-out preserves the original queue and does not fetch notes', async () => {
  (useSettingsStore.getState as jest.Mock).mockReturnValue({ honorReviewExclusions: false });
  expect(await applyReviewExclusions('token', assignments)).toBe(assignments);
  expect(getStudyMaterialsFromPermanentCache).not.toHaveBeenCalled();
  expect(getStudyMaterials).not.toHaveBeenCalled();
});

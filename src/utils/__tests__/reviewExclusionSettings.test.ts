import { permanentStorage } from '../permanentStorage';
import { useSettingsStore } from '../store';

afterEach(() => useSettingsStore.setState(useSettingsStore.getInitialState(), true));
it('honors existing exclusions by default', () => {
  expect(useSettingsStore.getInitialState().honorReviewExclusions).toBe(true);
});
it('defaults existing installations to enabled and preserves an explicit opt-out', async () => {
  const version = useSettingsStore.persist.getOptions().version;
  permanentStorage.set('wanikani-settings', JSON.stringify({ state: { lessonBatchSize: 10 }, version }));
  await useSettingsStore.persist.rehydrate();
  expect(useSettingsStore.getState().honorReviewExclusions).toBe(true);
  useSettingsStore.getState().setHonorReviewExclusions(false);
  await useSettingsStore.persist.rehydrate();
  expect(useSettingsStore.getState().honorReviewExclusions).toBe(false);
});

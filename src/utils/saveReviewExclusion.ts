import { createStudyMaterial, getStudyMaterials, updateStudyMaterial } from "./api";
import { setReviewExcluded } from "./reviewExclusions";

/** Fetch the latest note before editing so stale/offline display data cannot erase it. */
export async function saveReviewExclusion(apiToken: string, subjectId: number, excluded: boolean) {
  const readCurrent = async () => {
    const response = await getStudyMaterials(apiToken, { subject_ids: [subjectId] }, {
      skipCache: true, allowOfflineFallback: false,
    });
    if (!Array.isArray(response?.data)) throw new Error("Could not verify your existing WaniKani note");
    return response.data.find((material: any) => material?.data?.subject_id === subjectId);
  };
  const write = (material: any) => updateStudyMaterial(apiToken, material.id, {
    meaning_note: setReviewExcluded(material.data.meaning_note, excluded),
  });
  const current = await readCurrent();
  if (current?.id) return write(current);
  if (!excluded) return null;
  try {
    return await createStudyMaterial(apiToken, {
      subject_id: subjectId, meaning_note: setReviewExcluded("", true),
    });
  } catch (error) {
    // Another client may have created the material since our read.
    if (!(error instanceof Error) || !error.message.includes("422")) throw error;
    const latest = await readCurrent();
    if (!latest?.id) throw error;
    return write(latest);
  }
}

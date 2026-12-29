import * as SecureStore from "expo-secure-store";
import { readBunproKey, removeBunproKey, writeBunproKey } from "../bunpro-credentials";

const saved = new Map<string, string>();
const user = { id: "wk-1", username: "Portego" };
const legacy = "bunpro_frontend_api_token";

beforeEach(() => {
  saved.clear();
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => saved.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
    saved.set(key, value);
  });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
    saved.delete(key);
  });
});

it("limits migration to Portego, then reads only the account's own key", async () => {
  saved.set(legacy, "old");
  expect(await readBunproKey(null)).toBeNull();
  expect(await readBunproKey({ ...user, username: "Other" })).toBeNull();
  expect(await readBunproKey(user)).toBe("old");
  expect(saved.has(legacy)).toBe(false);
  expect(await readBunproKey({ ...user, id: "wk-2" })).toBeNull();
  await writeBunproKey(user, " replacement ");
  expect(await readBunproKey(user)).toBe("replacement");
});

it("finishes an outstanding save before logout and tolerates a failed delete", async () => {
  jest.mocked(SecureStore.deleteItemAsync).mockRejectedValue(new Error("delete failed"));
  await Promise.all([writeBunproKey(user, "new"), removeBunproKey(user)]);
  expect(await readBunproKey(user)).toBeNull();
  expect(Array.from(saved.values())).not.toContain("new");
});

it("rejects saving outside the private beta", async () => {
  await expect(writeBunproKey({ ...user, username: "Other" }, "key")).rejects.toThrow();
  expect(saved.size).toBe(0);
});

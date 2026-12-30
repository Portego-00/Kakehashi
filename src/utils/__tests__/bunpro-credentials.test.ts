import * as SecureStore from "expo-secure-store";
import { readBunproKey, removeBunproKey, writeBunproKey } from "../bunpro-credentials";

const saved = new Map<string, string>();
const user = { id: "wk-1", username: "Learner" };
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

it("never assigns an unscoped legacy key to a signed-in account", async () => {
  saved.set(legacy, "old");
  expect(await readBunproKey(null)).toBeNull();
  expect(await readBunproKey(user)).toBeNull();
  expect(await readBunproKey({ ...user, username: "Portego" })).toBeNull();
});

it("isolates credentials by account ID across saves, renames and disconnects", async () => {
  const other = { ...user, id: "wk-2" };
  await writeBunproKey(user, " first ");
  expect(await readBunproKey(other)).toBeNull();
  await writeBunproKey(other, "second");
  expect(await readBunproKey({ ...user, username: "Renamed" })).toBe("first");
  await removeBunproKey(other);
  expect(await readBunproKey(other)).toBeNull();
  expect(await readBunproKey(user)).toBe("first");
});

it("finishes an outstanding save before logout and tolerates a failed delete", async () => {
  jest.mocked(SecureStore.deleteItemAsync).mockRejectedValue(new Error("delete failed"));
  await Promise.all([writeBunproKey(user, "new"), removeBunproKey(user)]);
  expect(await readBunproKey(user)).toBeNull();
  expect(Array.from(saved.values())).not.toContain("new");
});

it("rejects saves without a valid account ID or token", async () => {
  await expect(writeBunproKey(null, "key")).rejects.toThrow();
  await expect(writeBunproKey({ ...user, id: "bad/id" }, "key")).rejects.toThrow();
  await expect(writeBunproKey(user, "  ")).rejects.toThrow();
  expect(saved.size).toBe(0);
});

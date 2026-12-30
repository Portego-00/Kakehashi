import * as SecureStore from "expo-secure-store";

type Account = { id: string; username: string } | null;
const keyPrefix = "bunpro_frontend_api_token";

function storageKey(user: Account) {
  return user?.id && /^[a-zA-Z0-9._-]+$/.test(user.id)
    ? `${keyPrefix}.${user.id}`
    : null;
}

// Serialize reads, replacement and deletion, including logout during a write.
let pending = Promise.resolve();
function serialize<T>(operation: () => Promise<T>) {
  const result = pending.then(operation);
  pending = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function erase(key: string) {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // A failed Keychain delete must not bring a disconnected account back.
    await SecureStore.setItemAsync(key, "");
  }
}

export function readBunproKey(user: Account) {
  const key = storageKey(user);
  return serialize(async () => {
    if (!key) return null;
    // A pre-account key has no verifiable owner. Never adopt it on a shared device.
    return (await SecureStore.getItemAsync(key))?.trim() || null;
  });
}

export function writeBunproKey(user: Account, token: string) {
  const key = storageKey(user);
  return serialize(async () => {
    if (!key || !token.trim()) throw new Error("Cannot connect Bunpro for this account.");
    await SecureStore.setItemAsync(key, token.trim());
  });
}

export function removeBunproKey(user: Account) {
  const key = storageKey(user);
  return serialize(async () => {
    if (!key) return;
    await erase(key);
  });
}

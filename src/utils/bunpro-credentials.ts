import * as SecureStore from "expo-secure-store";
import { isPortegoUsername } from "./portegoAccess";

type Account = { id: string; username: string } | null;
const legacyKey = "bunpro_frontend_api_token";

function storageKey(user: Account) {
  return user?.id && isPortegoUsername(user.username) && /^[a-zA-Z0-9._-]+$/.test(user.id)
    ? `${legacyKey}.${user.id}`
    : null;
}

// Serialize migration, replacement and deletion, including logout during a write.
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
    const value = await SecureStore.getItemAsync(key);
    if (value != null) return value.trim() || null;
    // Only the original Portego beta account can claim the pre-upgrade key.
    const legacy = (await SecureStore.getItemAsync(legacyKey))?.trim();
    if (!legacy) return null;
    await SecureStore.setItemAsync(key, legacy);
    await erase(legacyKey);
    return legacy;
  });
}

export function writeBunproKey(user: Account, token: string) {
  const key = storageKey(user);
  return serialize(async () => {
    if (!key || !token.trim()) throw new Error("Cannot connect Bunpro for this account.");
    await SecureStore.setItemAsync(key, token.trim());
    await erase(legacyKey);
  });
}

export function removeBunproKey(user: Account) {
  const key = storageKey(user);
  return serialize(async () => {
    if (!key) return;
    await erase(legacyKey);
    await erase(key);
  });
}

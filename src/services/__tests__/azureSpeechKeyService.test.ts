import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";
import { azureSpeechKeyService } from "../azureSpeechKeyService";

jest.mock("../../lib/supabase", () => ({ supabase: { rpc: jest.fn() } }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  setItem: jest.fn().mockResolvedValue(undefined),
}));

it("keeps the replacement when a background key refresh returns late", async () => {
  const stale = { key_id: "one", subscription_key: "old", region: "eastus", version: 1 };
  const fresh = { key_id: "two", subscription_key: "new", region: "westus", version: 2 };
  let finishRefresh!: () => void;
  (supabase.rpc as jest.Mock)
    .mockImplementationOnce(() => new Promise(resolve => {
      finishRefresh = () => resolve({ data: stale, error: null });
    }))
    .mockResolvedValueOnce({ data: { ...fresh, rotated: true }, error: null });
  const pending = azureSpeechKeyService.refreshActiveKeyFromServer();
  const result = await azureSpeechKeyService.rotateAfterKeyFailure(1, "one");
  finishRefresh();
  expect(result.key.keyId).toBe("two");
  await expect(pending).resolves.toEqual(result.key);
  await expect(azureSpeechKeyService.getActiveKey()).resolves.toEqual(result.key);
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
});

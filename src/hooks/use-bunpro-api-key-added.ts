import { useEffect, useState } from "react";

import { useAuthStore } from "../utils/store";
import { getStoredBunproApiToken } from "../utils/bunproApi";
import { useOptionalScreenIsFocused } from "../utils/navigation-focus";

export function useBunproApiKeyAdded(enabled = true): boolean {
  const focused = useOptionalScreenIsFocused();
  const accountId = useAuthStore(state => state.userData?.id);
  const [connectedId, setConnectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !focused || !accountId) {
      setConnectedId(null);
      return;
    }

    let active = true;
    void getStoredBunproApiToken().then((token) => {
      if (active) setConnectedId(token ? accountId : null);
    }, () => { if (active) setConnectedId(null); });

    return () => {
      active = false;
    };
  }, [accountId, enabled, focused]);

  return enabled && focused && connectedId !== null && connectedId === accountId;
}

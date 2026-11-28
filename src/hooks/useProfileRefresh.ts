import { useEffect, useRef } from "react";
import type { AccountEntry } from "../../shared/types";
import { isValidSteamId64 } from "../../shared/steamId";

/** Fetches missing names and avatars in the background, once per account per session. */
export const useProfileRefresh = (accounts: AccountEntry[], onChanged: () => void) => {
  const attempted = useRef(new Set<string>());

  useEffect(() => {
    const missing = accounts
      .filter(({ id64, avatar_url, steam_name }) => isValidSteamId64(id64) && (!avatar_url || !steam_name))
      .map((account) => account.id64)
      .filter((id) => !attempted.current.has(id));
    if (!missing.length) {
      return;
    }
    missing.forEach((id) => attempted.current.add(id));
    window.electronAPI.refreshAccountProfiles(missing).then(
      (changed) => (changed ? onChanged() : undefined),
      () => {
        // Profiles are cosmetic.
      },
    );
  }, [accounts, onChanged]);
};

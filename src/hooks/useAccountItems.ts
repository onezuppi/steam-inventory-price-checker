import { useEffect, useState } from "react";
import type { ItemRow } from "../../shared/types";

export const useAccountItems = (accountId: string, dataVersion: number): ItemRow[] => {
  const [items, setItems] = useState<ItemRow[]>([]);

  useEffect(() => {
    let outdated = false;
    window.electronAPI
      .getAccountItems(accountId)
      // The reason (an unreadable accounts file) is already reported by useAppData.
      .catch(() => [])
      .then((rows) => {
        if (!outdated) {
          setItems(rows);
        }
      });
    return () => {
      outdated = true;
    };
  }, [accountId, dataVersion]);

  return items;
};

import { useCallback, useState } from "react";
import type { Provider } from "../lib/itemSort";

const STORAGE_KEY = "price-provider";

const readProvider = (): Provider => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "steam" ? "steam" : "lis";
  } catch {
    return "lis";
  }
};

export const useProvider = () => {
  const [provider, setProvider] = useState<Provider>(readProvider);

  const chooseProvider = useCallback((next: Provider) => {
    setProvider(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The preference just will not persist.
    }
  }, []);

  return [provider, chooseProvider] as const;
};

import { useCallback, useState } from "react";
import { nextSort, Sort } from "../lib/itemSort";

export const useSort = <K extends string>(initial: Sort<K>) => {
  const [sort, setSort] = useState<Sort<K>>(initial);
  const toggle = useCallback((key: K) => setSort((current) => nextSort(current, key)), []);
  return { sort, toggle, setSort };
};

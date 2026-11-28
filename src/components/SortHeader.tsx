import type { Sort } from "../lib/itemSort";

interface SortHeaderProps<K extends string> {
  label: string;
  column: K;
  sort: Sort<K>;
  onSort: (column: K) => void;
  numeric?: boolean;
}

const SortHeader = <K extends string>({ label, column, sort, onSort, numeric = true }: SortHeaderProps<K>) => {
  const direction = sort.key === column ? sort.direction : undefined;
  const ariaSort = direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none";
  return (
    <th className={numeric ? "num" : undefined} aria-sort={ariaSort}>
      <button type="button" className="sort" data-dir={direction} onClick={() => onSort(column)}>
        {label}
      </button>
    </th>
  );
};

export default SortHeader;

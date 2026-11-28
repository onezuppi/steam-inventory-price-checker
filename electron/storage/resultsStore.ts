import path from "node:path";
import { emptyResults, ScanResults } from "../domain/results";
import { createJsonStore, JsonStore } from "./jsonStore";
import type { Notices } from "./notices";
import { decodeResults } from "./resultsCodec";

export type ResultsStore = JsonStore<ScanResults>;

// Nothing reads these two fields, but version 0.2.0 rejects a row without them. Writing them
// keeps the last scan readable after a rollback.
const forVersion020 = (results: ScanResults) => ({
  ...results,
  rows: Object.fromEntries(
    Object.entries(results.rows).map(([id64, row]) => [
      id64,
      { ...row, previous_total_value_usd: 0, change_percent: 0 },
    ]),
  ),
});

export const createResultsStore = (userDataDir: string, notices: Notices): ResultsStore =>
  createJsonStore<ScanResults>({
    file: path.join(userDataDir, "last_scan.json"),
    decode: decodeResults,
    empty: emptyResults,
    encode: forVersion020,
    notices,
  });

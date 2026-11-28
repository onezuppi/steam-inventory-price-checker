import path from "node:path";
import { emptyResults, ScanResults } from "../domain/results";
import { createJsonStore, JsonStore } from "./jsonStore";
import type { Notices } from "./notices";
import { decodeResults } from "./resultsCodec";

export type ResultsStore = JsonStore<ScanResults>;

export const createResultsStore = (userDataDir: string, notices: Notices): ResultsStore =>
  createJsonStore<ScanResults>({
    file: path.join(userDataDir, "last_scan.json"),
    decode: decodeResults,
    empty: emptyResults,
    notices,
  });

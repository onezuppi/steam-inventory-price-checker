import { invalidSteamId64Message, isValidSteamId64 } from "../../shared/steamId";
import type { InventorySnapshot } from "../domain/results";
import { HttpStatusError, RequestContext, SteamHttp } from "./httpClient";
import { addAssets, checkDescribed, checkPage, classKey, shortfall } from "./inventoryChecks";

export const APP_ID = 730;
const CONTEXT_ID = 2;
const PAGE_SIZE = 2000;
export const MAX_PAGES = 50;
const FATAL_STATUSES = [400, 401, 403, 404];

export interface Asset {
  assetid?: string;
  classid: string;
  instanceid: string;
  amount?: string;
}

export interface Description {
  classid: string;
  instanceid: string;
  market_hash_name?: string;
  marketable?: number;
}

export interface InventoryPage {
  success?: number;
  assets?: Asset[];
  descriptions?: Description[];
  more_items?: number;
  last_assetid?: string;
  total_inventory_count?: number;
}

export const summarizeInventory = (assets: Asset[], descriptions: Description[]): InventorySnapshot => {
  const byKey = new Map(descriptions.map((entry) => [classKey(entry), entry]));
  const counts = new Map<string, number>();
  const marketable = new Set<string>();
  for (const asset of assets) {
    const description = byKey.get(classKey(asset));
    const name = description?.market_hash_name;
    if (!name) {
      continue;
    }
    counts.set(name, (counts.get(name) ?? 0) + Number(asset.amount || 1));
    if (description.marketable !== 0) {
      marketable.add(name);
    }
  }
  return {
    assets_count: assets.length,
    item_types: counts.size,
    name_counts: Object.fromEntries(counts),
    unmarketable: [...counts.keys()].filter((name) => !marketable.has(name)),
  };
};

const readableFailure = (error: unknown): unknown => {
  if (!(error instanceof HttpStatusError) || !FATAL_STATUSES.includes(error.status)) {
    return error;
  }
  const reason =
    error.status === 401 || error.status === 403
      ? "This inventory is private, or Steam refused access. Set the inventory to public in Steam privacy settings"
      : "Steam did not find this inventory. Check the SteamID64";
  return new Error(`${reason} (HTTP ${error.status})`);
};

const fetchPage = async (http: SteamHttp, url: string, context: RequestContext): Promise<InventoryPage> => {
  const data = (await http.getJson(url, { ...context, fatalStatuses: FATAL_STATUSES })) as InventoryPage | null;
  if (data?.success !== 1) {
    throw new Error("inventory unavailable");
  }
  return data;
};

export const fetchInventory = async (
  http: SteamHttp,
  steamId: string,
  context: RequestContext = {},
): Promise<InventorySnapshot> => {
  if (!isValidSteamId64(steamId)) {
    throw new Error(invalidSteamId64Message(steamId));
  }
  const collected = new Map<string | symbol, Asset>();
  const cursors = new Set<string>();
  const descriptions: Description[] = [];
  let startAssetId: string | undefined;
  let hasMore = true;
  let stalled = false;
  let reported = 0;
  for (let page = 0; hasMore && !stalled && page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({ l: "english", count: String(PAGE_SIZE) });
    if (startAssetId) {
      params.set("start_assetid", startAssetId);
    }
    const url = `https://steamcommunity.com/inventory/${steamId}/${APP_ID}/${CONTEXT_ID}?${params}`;
    const data = await fetchPage(http, url, context).catch((error) => Promise.reject(readableFailure(error)));
    checkPage(data, page === 0);
    reported = Math.max(reported, Number(data.total_inventory_count) || 0);
    addAssets(collected, data.assets ?? []);
    descriptions.push(...(data.descriptions ?? []));
    hasMore = Boolean(data.more_items);
    startAssetId = data.last_assetid;
    stalled = hasMore && (!startAssetId || cursors.has(startAssetId));
    cursors.add(startAssetId ?? "");
  }
  const assets = [...collected.values()];
  checkDescribed(assets, descriptions);
  const snapshot = summarizeInventory(assets, descriptions);
  const incomplete = shortfall({ cutOff: hasMore, stalled, reported, received: assets.length }, MAX_PAGES);
  return incomplete ? { ...snapshot, incomplete } : snapshot;
};

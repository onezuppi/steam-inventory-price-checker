import type { Asset, Description, InventoryPage } from "./inventory";

export const classKey = (entry: { classid: string; instanceid: string }) => `${entry.classid}_${entry.instanceid}`;

const unusable = (what: string) => new Error(`Steam sent an incomplete inventory answer (${what})`);

const isAsset = (asset: Asset): boolean =>
  typeof asset?.classid === "string" &&
  typeof asset.instanceid === "string" &&
  (asset.amount === undefined || Number(asset.amount) > 0);

/**
 * Only the number 0 as the count confirms an empty inventory. Anything else without assets
 * and their descriptions is a broken answer, which must not read as "owns nothing".
 */
export const checkPage = (data: InventoryPage, isFirst: boolean): void => {
  const assets = data.assets ?? [];
  if (!Array.isArray(assets) || !assets.every(isAsset)) {
    throw unusable("unreadable assets");
  }
  if (!assets.length && !(isFirst && data.total_inventory_count === 0)) {
    throw unusable("no assets");
  }
  if (assets.length && !Array.isArray(data.descriptions)) {
    throw unusable("no descriptions");
  }
};

export const checkDescribed = (assets: Asset[], descriptions: Description[]): void => {
  const named = new Set(descriptions.filter((entry) => entry?.market_hash_name).map(classKey));
  if (!assets.every((asset) => named.has(classKey(asset)))) {
    throw unusable("items without a description");
  }
};

/** Pages may overlap, so an asset counts once. One without an id cannot be told apart and is kept. */
export const addAssets = (collected: Map<string | symbol, Asset>, assets: Asset[]): void => {
  for (const asset of assets) {
    collected.set(asset.assetid ? String(asset.assetid) : Symbol(), asset);
  }
};

export interface ReadEnd {
  /** The page limit was reached with more to read. */
  cutOff: boolean;
  /** Steam announced more but gave no new place to continue from. */
  stalled: boolean;
  reported: number;
  /** Distinct assets received. */
  received: number;
}

/** Why the counts are only lower bounds, if they are. */
export const shortfall = ({ cutOff, stalled, reported, received }: ReadEnd, maxPages: number): string | undefined => {
  if (stalled) {
    return "Steam announced more items but did not move on to the next page, so only part of the inventory was counted";
  }
  if (cutOff) {
    return `the inventory was cut off after ${maxPages} pages, so only part of it was counted`;
  }
  return reported > received
    ? `Steam reported ${reported} items but sent ${received}, so only part of the inventory was counted`
    : undefined;
};

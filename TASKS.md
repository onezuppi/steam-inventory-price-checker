# Steam Inventory Studio - tasks

## Next

- [ ] Decide whether to bring back account filters, a statistics table, and graphs. The old unused components were removed.
- [x] Add account editing and removal with confirmation.
- [x] Validate SteamID64 format before saving an account.
- [x] Restore the last completed scan after restarting the application.

## Reliability

- [x] Add automated tests for price parsing, cache expiration, inventory aggregation, and change calculations.
- [x] Add a visible cancel action for long-running scans.
- [x] Improve handling and presentation of rate limits, private inventories, and unavailable prices.

## Data and export

- [ ] Add CSV and JSON export for the aggregated inventory.
- [x] Store scan history so value changes can be viewed over time.
- [ ] Show which price source and timestamp were used for each item.

## Release

- [x] Build and verify a distributable installer for Windows.
- [x] Move user-managed accounts and cache data to a documented per-user data directory.
- [x] Add a short README with setup, development, and release commands.
- [ ] Sign the installer: it needs a code signing certificate.
- [ ] Decide on auto-update.
- [ ] `npm audit` reports moderate `minimatch` findings inside `electron-builder` 26 (build time only). Update when it ships a fix.

## Open findings from the second review

- [ ] Show the headline and the item table from one snapshot. They are read by separate IPC calls, so the table can lag behind. History written by the old version has no item lines, so say when no breakdown is available. Results of an unreleased format can pair an old total with a newer shared price.
- [ ] Report account removal or SteamID64 change by what was really written. If `accounts.json` is saved and `last_scan.json` is not, the window does not refresh and old results can return when the ID is added again.
- [ ] Make `test:electron` fail when `sandbox` is disabled. It cannot tell that apart from a renderer that only has Node.js integration off.
- [ ] Count and sort the "Accounts" column by the selected price provider only.
- [ ] Use one rounding rule for item rows and totals. Sub-cent LIS-SKINS prices can make rows differ from the total by a cent.
- [ ] Verify against real Steam (not verified): an unsellable item without `market_hash_name` rejects the whole inventory, and a marketable item without a listing keeps the account incomplete if `priceoverview` answers HTTP 500 or `success:false`.
- [ ] Verify against real services (2026-11-28: 13 real inventories of 6 to 388 assets kept the shapes below, and two real 429 answers were waited out; no empty or multi-page inventory was available): the shapes below held, with no 429 and no second page; still unchecked for empty, multi-page and other inventories): `total_inventory_count` is a number (0 for an empty inventory), assets carry `assetid`, and the LIS-SKINS export has no rows without a name or price. One nameless row stops LIS-SKINS history for every account that owns an unlisted item.
- [ ] Name the upgrade backup after its content, so that rollback and a second upgrade still get a fresh copy.
- [ ] Give history points their own ID instead of matching them by `ts`.
- [ ] Say why a row is incomplete after a first scan was cancelled while prices loaded: it keeps no error and no pending count.
- [ ] The 30d and 7d charts fall back to the last two points even when they are older than the range (same as 0.1.1).
- [ ] Remove `change_percent` and `previous_total_value_usd`, or use them: the UI never reads them.

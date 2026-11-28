# Steam Inventory Price Checker - tasks

**English** | [Русский](TASKS.ru.md)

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
- [x] Code signing: decided on 2026-11-28 not to sign the installer. SmartScreen can warn, and updates rely on GitHub release access alone.
- [x] Add auto-update from GitHub releases: it downloads and installs only on request.
- [x] Check one real update between two published releases: on 2026-11-28 the installed 0.3.0 updated itself to 0.3.1 through both buttons. Nothing was downloaded before the first press, and 13 accounts and 7 history points were kept.
- [ ] `package.json` overrides `minimatch` to 11.0.8 inside `electron-builder` 26 (GHSA-g3hv-75wg-m249). Remove the override when `electron-builder` depends on a fixed version itself. The macOS-only `@electron/universal` path was not run.

## Open checks against real services

- [ ] Verify against real Steam (not verified): an unsellable item without `market_hash_name` rejects the whole inventory, and a marketable item without a listing keeps the account incomplete if `priceoverview` answers HTTP 500 or `success:false`.
- [ ] Verify against real services: `total_inventory_count` is a number (0 for an empty inventory), assets carry `assetid`, and the LIS-SKINS export has no rows without a name or price. One nameless row stops LIS-SKINS history for every account that owns an unlisted item. On 2026-11-28, 13 real inventories of 6 to 388 assets kept these shapes, and two real 429 answers were waited out. A real empty inventory answered `success: 1` with `total_inventory_count: 0`, and version 0.2.0 valued it as a complete $0. No multi-page inventory was found: the largest of 80 open ones had 962 assets. Fake-server tests cover multiple pages only for the assumed shape.

## Left open after the third review (2026-11-28)

- [ ] Code running in a compromised renderer could ask to download and install the latest release of this repository without a click. A native confirmation in the main process would close it.
- [ ] LIS-SKINS totals saved by 0.2.0 with sub-cent prices can differ from the item table by a cent until the next scan.
- [ ] The release workflow checks only `version` and `path` in `latest.yml`, not the file list, size or SHA-512.
- [ ] A history point without an ID and a new point with the same millisecond `ts` count as one point.
- [ ] After the system clock moves back, the 7d and 30d charts can show points dated in the future.

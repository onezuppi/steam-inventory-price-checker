# Steam Inventory Studio — tasks

## Next

- [ ] Connect the existing filters, statistics table, and graphs components to the main screen.
- [ ] Add account editing and removal with confirmation.
- [ ] Validate SteamID64 format before saving an account.
- [ ] Restore the last completed scan after restarting the application.

## Reliability

- [ ] Add automated tests for price parsing, cache expiration, inventory aggregation, and change calculations.
- [ ] Add a visible cancel action for long-running scans.
- [ ] Improve handling and presentation of rate limits, private inventories, and unavailable prices.

## Data and export

- [ ] Add CSV and JSON export for the aggregated inventory.
- [ ] Store scan history so value changes can be viewed over time.
- [ ] Show which price source and timestamp were used for each item.

## Release

- [ ] Build and verify a distributable installer for Windows.
- [ ] Move user-managed accounts and cache data to a documented per-user data directory.
- [ ] Add a short README with setup, development, and release commands.

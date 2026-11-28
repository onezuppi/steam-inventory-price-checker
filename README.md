# Steam Inventory Price Checker

**English** | [Русский](README.ru.md)

A Windows app that values the CS2 inventories of several Steam accounts at Steam Market and LIS-SKINS prices. The interface is in English.

This project is not affiliated with Valve, Steam or LIS-SKINS.

![Total value of all accounts and the value chart](docs/screenshots/overview.png)

The screenshots show demo data: the accounts, their items and the prices are made up.

## Features

- The total value and the value of each account.
- Switching between Steam and LIS-SKINS prices.
- An item list and the five most valuable positions to sell.
- Value history with a chart.
- Adding, editing and removing accounts.
- Scan cancellation.
- Updates from GitHub releases at the press of a button.

## Screenshots

### Items

Each item with both prices, the LIS-SKINS to Steam ratio and the accounts that hold it.

![Item table](docs/screenshots/items.png)

### Steam prices

![Total value at Steam Market prices](docs/screenshots/steam-prices.png)

### Adding an account

![Add account dialog](docs/screenshots/add-account.png)

## Installation

1. Open the [releases page](https://github.com/onezuppi/steam-inventory-price-checker/releases).
2. Download `steam-inventory-price-checker-<version>-setup.exe`.
3. Run the installer.

The installer is not signed, and there are no plans to sign it. Windows SmartScreen may show a warning. Download the installer only from the releases page of this repository.

## Updates

Version 0.2.0 and earlier do not update themselves. Install the next version over them by hand.

Versions after 0.2.0 check the GitHub releases of this repository once at startup.

1. If there is a new version, a **Download update** button appears at the bottom of the sidebar.
2. After the download, a **Restart and install** button appears.

- The app downloads and installs nothing until you press a button. Closing the app does not start an installation either.
- The install button is disabled while a scan is running or queued.
- If the check fails, for example without a network, the app shows nothing and works as usual.
- The app does not offer drafts or pre-releases. It does not install an older version either.

### What you trust

The installer is not signed. The app compares the downloaded file with the SHA-512 checksum in `latest.yml` of the same release. This protects against a damaged download. It does not prove who built the file.

So you trust:

- GitHub and the HTTPS connection to it;
- everyone who can change the releases of this repository, including the owner, their tokens and their account;
- the **Release** workflow, the GitHub Actions it uses and the npm packages the app is built with;
- your computer: programs running under your user account can change the downloaded file.

Anyone who gains the right to publish releases can offer their own installer to all users. The installation still starts only after a button press.

## First run

1. Press **Add account**.
2. Enter a name and a SteamID64. It is 17 digits starting with `7656119`.
3. Press **Scan**.

The account's inventory must be public in the Steam privacy settings. The app needs no password or API key.

## Why a scan takes a long time

Steam limits the request rate. The app asks for the price of each item type separately, with a 4.2 second pause. For example, 200 item types without a cache take about 15 minutes.

- Values appear while the scan runs.
- Fresh prices come from the cache.
- You can cancel a scan.
- If Steam asks to wait, the app pauses.

## Marks on totals

- An incomplete total and a total based on old prices are marked. They are not recorded in history as a new observation.
- If Steam confirms that an item no longer has a price, the last known price is used. Such a history point is marked as approximate.
- Some values saved by old versions have no item list. The app says so. A scan restores the list.
- The value of one item type on one account is rounded to a cent. All totals are sums of these amounts.
- Values from version 0.1.1 are marked as unverified.
- The value of an account that was not part of a scan is carried into a new point only if it is at most 24 hours old.

## Where the data is stored

The installed app stores its data in `%APPDATA%\steam-inventory-price-checker`:

| File | Content |
|---|---|
| `accounts.json` | the account list |
| `last_scan.json` | results of the last scan |
| `scan_history.json` | value history |
| `price_cache.json` | Steam price cache |

Before you update or go back to an older version, close the app and copy this folder. If the app finds a damaged file, it saves a copy next to it. If version 0.1.1 or older wrote a file last, the app saves a `*.before-upgrade-<code>.bak` copy before changing it. The code depends on the content, so a new copy appears after a rollback and a second upgrade.

The app connects to `steamcommunity.com`, Steam image servers and `lis-skins.com`. The installed app also connects to GitHub for updates.

## Development

You need Node.js 22.12 or newer.

```bash
npm ci
npm run dev
```

In development mode the account list is `accounts.json` in the project root. This file and its copies are excluded from git. Do not force-add them: SteamIDs are personal data.

File format:

```json
[{ "nickname": "main", "id64": "7656119XXXXXXXXXX" }]
```

Write the SteamID64 as a string, in quotes.

### Checks

| Command | What it checks |
|---|---|
| `npm run typecheck` | types |
| `npm test` | tests without network access |
| `npm run build` | the build |
| `npm run test:production` | production build files |
| `npm run test:electron` | Electron window protection, needs `npm run build` |

CI also builds the installer and runs `scripts/verify-installed.mjs`: it installs the app, opens its first screen and uninstalls it. The script refuses to run outside CI.

### Building the installer

```bash
npm run electron:build
```

The installer appears in the `release` folder.

The icon is drawn by `python scripts/make-icon.py`. It needs the Pillow library.

## Publishing a release

1. Raise the version: `npm version <version> --no-git-tag-version`.
2. Commit and wait for CI to pass.
3. Create and push the `v<version>` tag.

The **Release** workflow builds the installer, checks `latest.yml` and checks the installation. Then it creates a draft, uploads the installer, the `.blockmap` and `latest.yml`, and only then publishes the release. The tag must match the version in `package.json`. A version with a suffix, such as `1.0.0-rc.1`, is published as a pre-release.

Installed apps take updates only from the latest full release. Do not delete these three files from it and do not upload them by hand from another build.

## License

[MIT](LICENSE)

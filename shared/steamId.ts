// Individual accounts: 76561197960265728 plus a 32-bit account number.
// Equal-length digit strings compare correctly as strings, so no BigInt is needed.
const MIN_ID64 = "76561197960265728";
const MAX_ID64 = "76561202255233023";

export const isValidSteamId64 = (value: string): boolean =>
  /^\d{17}$/.test(value) && value >= MIN_ID64 && value <= MAX_ID64;

export const invalidSteamId64Message = (value: string): string =>
  `Invalid SteamID64 "${value}": expected 17 digits, usually starting with 7656119`;

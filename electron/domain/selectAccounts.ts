/** No target list (or an empty one) means every account. */
export const selectAccounts = <T extends { id64: string }>(accounts: T[], targetIds?: string[]): T[] => {
  if (!targetIds?.length) {
    return accounts;
  }
  const wanted = new Set(targetIds.map(String));
  return accounts.filter((account) => wanted.has(account.id64));
};
/** Checks a target list from the renderer. A malformed one must not turn into "every account". */
export const parseTargets = (value: unknown): string[] | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (Array.isArray(value) && value.length && value.every((id): id is string => typeof id === "string")) {
    return value;
  }
  throw new Error("Invalid account list");
};

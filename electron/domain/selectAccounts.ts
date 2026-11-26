/** No target list (or an empty one) means every account. */
export const selectAccounts = <T extends { id64: string }>(accounts: T[], targetIds?: string[]): T[] => {
  if (!targetIds?.length) {
    return accounts;
  }
  const wanted = new Set(targetIds.map(String));
  return accounts.filter((account) => wanted.has(account.id64));
};

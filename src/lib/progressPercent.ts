import type { ProgressFrame } from "../../shared/types";

const ratio = (done: number, total: number) => (done / Math.max(total, 1)) * 100;

export const progressPercent = (progress: ProgressFrame | null): number => {
  switch (progress?.stage) {
    case "inventory":
      return ratio(progress.completedAccounts, progress.totalAccounts);
    case "pricing":
      // With nothing left to ask Steam, pricing is already done.
      return progress.totalItems ? ratio(progress.processedItems, progress.totalItems) : 0;
    case "finished":
      return 100;
    default:
      return 0;
  }
};

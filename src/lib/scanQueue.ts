/** A target is an account's SteamID64, or "all". */
export const enqueue = (queue: string[], active: string | null, target: string): string[] =>
  active === target || queue.includes(target) ? queue : [...queue, target];

/** target -> position in line, 1 being the scan that is running. */
export const scanOrder = (queue: string[], active: string | null): Record<string, number> => {
  const targets = active ? [active, ...queue] : queue;
  return Object.fromEntries([...new Set(targets)].map((target, index) => [target, index + 1]));
};

export const refusalMessage = (reason: string): string => `Could not start the scan: ${reason}`;

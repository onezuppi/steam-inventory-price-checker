/** Messages about stored data that the user has to know about. */
export interface Notices {
  add(message: string): void;
  list(): string[];
}

export const createNotices = (): Notices => {
  const messages = new Set<string>();
  return {
    add: (message) => void messages.add(message),
    list: () => [...messages],
  };
};

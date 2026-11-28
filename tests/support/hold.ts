/** Lets a test freeze matching requests, to observe or cancel a scan in the middle. */
export interface Hold {
  /** Requests whose URL contains `text` will wait. */
  on(text: string): void;
  release(): void;
  /** Resolves once a request is waiting. */
  reached(): Promise<void>;
  wait(url: string, signal?: AbortSignal): Promise<void>;
}

export const holdUntilReleased = (): Hold => {
  let pattern: string | null = null;
  let waiting: (() => void)[] = [];
  let announce: () => void = () => {};
  let arrival = Promise.resolve();

  return {
    on(text) {
      pattern = text;
      arrival = new Promise((resolve) => (announce = resolve));
    },
    release() {
      pattern = null;
      waiting.forEach((resume) => resume());
      waiting = [];
    },
    reached: () => arrival,
    wait(url, signal) {
      if (!pattern || !url.includes(pattern)) {
        return Promise.resolve();
      }
      return new Promise((resolve, reject) => {
        waiting.push(resolve);
        signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
        announce();
      });
    },
  };
};

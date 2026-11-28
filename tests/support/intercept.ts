import { createTestBackend } from "./backend";
import type { World } from "./harness";

/** Answers some requests itself; null leaves the request to the fake Steam. */
export type Intercept = (url: string) => Response | null;

export const bootWith = (world: World, intercept: Intercept) =>
  createTestBackend({
    dir: world.dir,
    now: () => world.clock.now,
    sleep: async (ms) => void (world.clock.now += ms),
    fetch: async (input, init) => intercept(String(input)) ?? world.steam.fetch(input, init),
  });

export const answering = (match: string, answer: (url: string) => unknown): Intercept => (url) =>
  url.includes(match) ? new Response(JSON.stringify(answer(url))) : null;

import { EventEmitter } from "node:events";
import type { ProgressFrame } from "../../shared/types";

const IDLE: ProgressFrame = {
  stage: "idle",
  message: "waiting",
  completedAccounts: 0,
  totalAccounts: 0,
  processedItems: 0,
  totalItems: 0,
  errors: [],
  revision: 0,
};

export const createProgressReporter = () => {
  const emitter = new EventEmitter();
  let frame = IDLE;

  const update = (patch: Partial<ProgressFrame>) => {
    frame = { ...frame, ...patch };
    emitter.emit("progress", { ...frame, errors: [...frame.errors] });
  };
  /** An update that also announces that the readable results have changed. */
  const publish = (patch: Partial<ProgressFrame>) => update({ ...patch, revision: frame.revision + 1 });

  return {
    update,
    publish,
    reset: () => update({ ...IDLE, revision: frame.revision }),
    addError: (message: string) => update({ errors: [...frame.errors, message] }),
    fail: (message: string) => publish({ stage: "error", message, errors: [...frame.errors, message] }),
    subscribe(listener: (next: ProgressFrame) => void) {
      emitter.on("progress", listener);
      return () => void emitter.removeListener("progress", listener);
    },
  };
};

export type ProgressReporter = ReturnType<typeof createProgressReporter>;

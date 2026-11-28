import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProgressFrame } from "../../shared/types";
import { readableError } from "../lib/messages";
import { enqueue, refusalMessage, scanOrder } from "../lib/scanQueue";

const ENDED: ProgressFrame["stage"][] = ["finished", "cancelled", "error", "unsaved"];

/** Scans are requested per account (or "all") and run one after another. */
export const useScanQueue = (onResultsChanged: () => void) => {
  const [progress, setProgress] = useState<ProgressFrame | null>(null);
  const [isCollecting, setIsCollecting] = useState(false);
  const [queue, setQueue] = useState<string[]>([]);
  const [activeTarget, setActiveTarget] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const seenRevision = useRef(0);

  const finishActive = useCallback(() => {
    setIsCollecting(false);
    setActiveTarget(null);
  }, []);

  useEffect(
    () =>
      window.electronAPI.onProgress((frame) => {
        setProgress(frame);
        if (ENDED.includes(frame.stage)) {
          finishActive();
        } else if (frame.stage !== "idle") {
          setIsCollecting(true);
        }
        if (frame.revision !== seenRevision.current) {
          seenRevision.current = frame.revision;
          onResultsChanged();
        }
      }),
    [finishActive, onResultsChanged],
  );

  useEffect(() => {
    if (isCollecting || activeTarget || !queue.length) {
      return;
    }
    const [next, ...rest] = queue;
    setQueue(rest);
    setActiveTarget(next);
    setIsCollecting(true);
    // Resolves as soon as the scan has started; it rejects only when the start is refused.
    window.electronAPI.startCollection(next === "all" ? undefined : [next]).catch((error) => {
      setStartError(refusalMessage(readableError(error)));
      finishActive();
    });
  }, [queue, isCollecting, activeTarget, finishActive]);

  const triggerCollection = useCallback(
    (target: string) => {
      setStartError(null);
      setQueue((pending) => enqueue(pending, activeTarget, target));
    },
    [activeTarget],
  );

  const cancelRunning = useCallback(() => {
    window.electronAPI.cancelCollection().catch((error) => setStartError(readableError(error)));
  }, []);

  /** Removes one target: from the line if it is waiting, or by cancelling it if it runs. */
  const cancelTarget = useCallback(
    (target: string) => {
      setQueue((pending) => pending.filter((entry) => entry !== target));
      if (activeTarget === target) {
        cancelRunning();
      }
    },
    [activeTarget, cancelRunning],
  );

  const cancelAll = useCallback(() => {
    setQueue([]);
    cancelRunning();
  }, [cancelRunning]);

  const order = useMemo(() => scanOrder(queue, activeTarget), [activeTarget, queue]);

  return {
    progress,
    isCollecting,
    activeTarget,
    queuedCount: queue.length,
    scanOrder: order,
    startError,
    triggerCollection,
    cancelTarget,
    cancelAll,
  };
};

export type ScanQueue = ReturnType<typeof useScanQueue>;

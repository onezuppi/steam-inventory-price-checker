import { useEffect, useState } from "react";
import type { UpdateState } from "../../shared/types";
import { readableError } from "../lib/messages";
import { updateView } from "../lib/updateView";

const useUpdateState = (): UpdateState => {
  const [state, setState] = useState<UpdateState>({ status: "none" });

  useEffect(() => {
    const unsubscribe = window.electronAPI.onUpdateState(setState);
    // The check may have finished before this window started listening.
    window.electronAPI.getUpdateState().then(
      (current) => setState((seen) => (seen.status === "none" ? current : seen)),
      () => {},
    );
    return unsubscribe;
  }, []);

  return state;
};

/** `scanBusy` covers a running scan and queued ones: an install must not cut either short. */
const UpdateNotice = ({ scanBusy }: { scanBusy: boolean }) => {
  const view = updateView(useUpdateState(), scanBusy);
  const [error, setError] = useState("");
  if (!view) {
    return null;
  }
  const act = () => {
    setError("");
    const run = view.action === "install" ? window.electronAPI.installUpdate : window.electronAPI.downloadUpdate;
    run().catch((failure) => setError(readableError(failure)));
  };
  return (
    <div className="update-notice" role="status">
      <p>{error || view.text}</p>
      {view.action ? (
        <button type="button" className="btn" onClick={act} disabled={view.disabled}>
          {view.label}
        </button>
      ) : null}
    </div>
  );
};

export default UpdateNotice;

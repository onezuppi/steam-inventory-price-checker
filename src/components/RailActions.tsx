import type { ScanQueue } from "../hooks/useScanQueue";

interface RailActionsProps {
  scan: ScanQueue;
  selectedId: string;
  scopeTitle: string;
  activeScanTitle: string;
  onAddAccount: () => void;
  onEditAccount: () => void;
}

const RailActions = (props: RailActionsProps) => {
  const { scan, selectedId } = props;
  const isAll = selectedId === "all";
  return (
    <div className="rail-actions">
      <button
        type="button"
        className="btn primary"
        disabled={scan.isCollecting}
        onClick={() => scan.triggerCollection(selectedId)}
      >
        {scan.isCollecting
          ? `Scanning ${props.activeScanTitle}...`
          : `Scan ${isAll ? "all accounts" : props.scopeTitle}`}
      </button>
      {scan.isCollecting ? (
        <button type="button" className="btn" onClick={scan.cancelAll}>
          {scan.queuedCount ? "Cancel all scans" : "Cancel scan"}
        </button>
      ) : null}
      {!isAll && !scan.isCollecting ? (
        <button type="button" className="btn" onClick={() => scan.triggerCollection("all")}>
          Scan all accounts
        </button>
      ) : null}
      {!isAll ? (
        <button type="button" className="btn ghost" onClick={props.onEditAccount}>
          Edit account
        </button>
      ) : null}
      <button type="button" className="btn ghost" onClick={props.onAddAccount}>
        Add account
      </button>
    </div>
  );
};

export default RailActions;

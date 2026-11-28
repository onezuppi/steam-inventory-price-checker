import type { AccountEntry, AccountStats } from "../../shared/types";
import type { ScanQueue } from "../hooks/useScanQueue";
import type { Provider } from "../lib/itemSort";
import { accountSubtitle } from "../lib/messages";
import { formatAmount, rowAmount, scopeAmount } from "../lib/valuation";
import AccountRow, { RowAction } from "./AccountRow";
import RailActions from "./RailActions";
import UpdateNotice from "./UpdateNotice";

interface AccountRailProps {
  accounts: AccountEntry[];
  rows: AccountStats[];
  provider: Provider;
  selectedId: string;
  scopeTitle: string;
  scan: ScanQueue;
  onSelect: (id: string) => void;
  onAddAccount: () => void;
  onEditAccount: () => void;
}

const actionFor = (scan: ScanQueue, id64: string): RowAction =>
  scan.scanOrder[id64]
    ? { label: "Cancel", onClick: () => scan.cancelTarget(id64) }
    : { label: "Scan", onClick: () => scan.triggerCollection(id64) };

const AccountRail = (props: AccountRailProps) => {
  const { accounts, rows, provider, selectedId, scan, onSelect } = props;
  const rowsById = new Map(rows.map((row) => [row.id64, row]));
  const activeScanTitle =
    scan.activeTarget === "all"
      ? "all accounts"
      : (accounts.find((account) => account.id64 === scan.activeTarget)?.nickname ?? scan.activeTarget ?? "");

  return (
    <aside className="rail">
      <h1 className="brand">Inventory</h1>
      <ul className="accounts">
        <AccountRow
          title="All accounts"
          subtitle={accountSubtitle(scan.scanOrder.all, undefined, undefined)}
          value={formatAmount(scopeAmount(rows, provider))}
          active={selectedId === "all"}
          onSelect={() => onSelect("all")}
        />
        {accounts.map((account) => {
          const row = rowsById.get(account.id64);
          return (
            <AccountRow
              key={account.id64}
              title={account.nickname}
              account={{
                avatar: row?.avatar_url || account.avatar_url || undefined,
                action: actionFor(scan, account.id64),
              }}
              subtitle={accountSubtitle(scan.scanOrder[account.id64], row, account)}
              value={formatAmount(rowAmount(row, provider))}
              active={selectedId === account.id64}
              onSelect={() => onSelect(account.id64)}
            />
          );
        })}
      </ul>
      <RailActions
        scan={scan}
        selectedId={selectedId}
        scopeTitle={props.scopeTitle}
        activeScanTitle={activeScanTitle}
        onAddAccount={props.onAddAccount}
        onEditAccount={props.onEditAccount}
      />
      <UpdateNotice scanBusy={scan.isCollecting || scan.queuedCount > 0} />
    </aside>
  );
};

export default AccountRail;

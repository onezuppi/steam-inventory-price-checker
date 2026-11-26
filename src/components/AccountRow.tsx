import { Avatar } from "@mantine/core";
import type { KeyboardEvent, MouseEvent } from "react";
import type { Subtitle } from "../lib/messages";

export interface RowAction {
  label: "Scan" | "Cancel";
  onClick: () => void;
}

export interface AccountRowProps {
  title: string;
  /** Omitted for the "all accounts" row, which has no avatar and no scan link. */
  account?: { avatar?: string; action: RowAction };
  subtitle: Subtitle;
  /** Already formatted. */
  value: string;
  active: boolean;
  onSelect: () => void;
}

const AccountRow = ({ title, account, subtitle, value, active, onSelect }: AccountRowProps) => {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      onSelect();
    }
  };
  const onActionClick = (event: MouseEvent) => {
    event.stopPropagation();
    account?.action.onClick();
  };

  return (
    <li>
      <div
        className="account"
        data-active={active || undefined}
        onClick={onSelect}
        role="button"
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        {account ? (
          <Avatar radius={3} src={account.avatar} size={28}>
            {(title || "?").slice(0, 1).toUpperCase()}
          </Avatar>
        ) : (
          <span className="account-all" aria-hidden="true" />
        )}
        <span className="account-name">
          <span className="account-title">{title}</span>
          <span className="account-sub" data-tone={subtitle.failed ? "loss" : undefined} title={subtitle.title}>
            {subtitle.text}
          </span>
        </span>
        <span className="account-end">
          <span className="account-value">{value}</span>
          {account ? (
            <button type="button" className="scan-link" onClick={onActionClick}>
              {account.action.label}
            </button>
          ) : null}
        </span>
      </div>
    </li>
  );
};

export default AccountRow;

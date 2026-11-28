import { Text } from "@mantine/core";

interface DeleteAccountProps {
  nickname: string;
  isConfirming: boolean;
  disabled: boolean;
  onAsk: () => void;
  onKeep: () => void;
  onConfirm: () => void;
}

const DeleteAccount = ({ nickname, isConfirming, disabled, onAsk, onKeep, onConfirm }: DeleteAccountProps) => {
  if (!isConfirming) {
    return (
      <button type="button" className="btn ghost" onClick={onAsk} disabled={disabled}>
        Delete account
      </button>
    );
  }
  return (
    <>
      <Text size="sm">
        Delete {nickname}? Its saved results are removed and a running or queued scan of it is cancelled. Past scans
        stay in the history file, but this account no longer counts in any total.
      </Text>
      <button type="button" className="btn danger" onClick={onConfirm} disabled={disabled}>
        Confirm delete
      </button>
      <button type="button" className="btn ghost" onClick={onKeep} disabled={disabled}>
        Keep account
      </button>
    </>
  );
};

export default DeleteAccount;

import { Modal, Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import type { AccountEntry } from "../../shared/types";
import { useAccountForm } from "../hooks/useAccountForm";
import AccountFields from "./AccountFields";
import DeleteAccount from "./DeleteAccount";

interface EditAccountModalProps {
  /** null while the dialog is closed. */
  account: AccountEntry | null;
  onClose: () => void;
  /** `previousId` no longer exists when it differs from `id64`; `id64` is null after a delete. */
  onChanged: (previousId: string, id64: string | null) => Promise<void>;
}

const EditAccountModal = ({ account, onClose, onChanged }: EditAccountModalProps) => {
  const form = useAccountForm();
  const [isConfirming, setIsConfirming] = useState(false);
  const originalId = account?.id64 ?? "";
  const { reset } = form;

  // Filled when the dialog opens. Reloads during a scan must not overwrite what is being typed.
  useEffect(() => {
    reset(account ? { nickname: account.nickname, id64: account.id64 } : undefined);
    setIsConfirming(false);
  }, [originalId, reset]);

  const apply = async (task: () => Promise<string | null>) => {
    const done = await form.run(async () => onChanged(originalId, await task()));
    if (done) {
      onClose();
    }
  };
  const save = () =>
    apply(async () => {
      const input = await form.checkedInput(originalId);
      await window.electronAPI.updateAccount(originalId, input);
      return input.id64;
    });
  const remove = () =>
    apply(async () => {
      await window.electronAPI.deleteAccount(originalId);
      return null;
    });
  const changesId = form.value.id64.trim() !== originalId;

  return (
    <Modal opened={account !== null} onClose={onClose} title="Edit account" centered>
      <Stack>
        <AccountFields value={form.value} onChange={form.setValue} />
        {changesId ? (
          <Text size="sm" color="dimmed">
            A different SteamID64 is a different account: the saved results of this one are removed.
          </Text>
        ) : null}
        {form.error ? <Text color="red">{form.error}</Text> : null}
        <button type="button" className="btn primary" onClick={save} disabled={form.isBusy}>
          {form.isBusy ? "Saving..." : "Save"}
        </button>
        <DeleteAccount
          nickname={account?.nickname ?? ""}
          isConfirming={isConfirming}
          disabled={form.isBusy}
          onAsk={() => setIsConfirming(true)}
          onKeep={() => setIsConfirming(false)}
          onConfirm={remove}
        />
      </Stack>
    </Modal>
  );
};

export default EditAccountModal;

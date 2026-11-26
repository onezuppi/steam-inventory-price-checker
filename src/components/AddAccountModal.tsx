import { Modal, Stack, Text } from "@mantine/core";
import { useAccountForm } from "../hooks/useAccountForm";
import AccountFields from "./AccountFields";

interface AddAccountModalProps {
  opened: boolean;
  onClose: () => void;
  onAdded: (id64: string) => Promise<void>;
}

const AddAccountModal = ({ opened, onClose, onAdded }: AddAccountModalProps) => {
  const form = useAccountForm();

  const save = async () => {
    const saved = await form.run(async () => {
      const input = await form.checkedInput();
      await window.electronAPI.addAccount(input);
      await onAdded(input.id64);
    });
    if (saved) {
      form.reset();
      onClose();
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title="Add account" centered>
      <Stack>
        <AccountFields value={form.value} onChange={form.setValue} />
        {form.error ? <Text color="red">{form.error}</Text> : null}
        <button type="button" className="btn primary" onClick={save} disabled={form.isBusy}>
          {form.isBusy ? "Saving..." : "Save"}
        </button>
      </Stack>
    </Modal>
  );
};

export default AddAccountModal;

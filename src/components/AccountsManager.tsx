import { Button, Group, Stack, Table, TextInput, Title } from "@mantine/core";
import React from "react";
import type { AccountEntry } from "../types/models";

interface AccountsManagerProps {
  accounts: AccountEntry[];
  setAccounts: (value: AccountEntry[]) => void;
  onSave: () => void;
  isSaving?: boolean;
}

const sanitize = (value: string) => value.trim();

const AccountsManager: React.FC<AccountsManagerProps> = ({ accounts, setAccounts, onSave, isSaving }) => {
  const updateRow = (index: number, key: keyof AccountEntry, value: string) => {
    const updated = [...accounts];
    updated[index] = { ...updated[index], [key]: sanitize(value) };
    setAccounts(updated);
  };

  const addRow = () => {
    setAccounts([...accounts, { nickname: "", id64: "" }]);
  };

  const removeRow = (index: number) => {
    const reduced = accounts.filter((_, idx) => idx !== index);
    setAccounts(reduced);
  };

  return (
    <Stack spacing="md">
      <Group position="apart">
        <Title order={3}>Accounts</Title>
        <Group>
          <Button size="sm" variant="outline" onClick={addRow}>
            Add row
          </Button>
          <Button size="sm" onClick={onSave} loading={isSaving}>
            Save list
          </Button>
        </Group>
      </Group>
      <Table striped highlightOnHover verticalSpacing="sm">
        <thead>
          <tr>
            <th>Nickname</th>
            <th>SteamID64</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account, index) => (
            <tr key={`${account.id64}-${index}`}>
              <td>
                <TextInput value={account.nickname} onChange={(event) => updateRow(index, "nickname", event.target.value)} />
              </td>
              <td>
                <TextInput value={account.id64} onChange={(event) => updateRow(index, "id64", event.target.value)} />
              </td>
              <td>
                <Button size="xs" variant="light" color="red" onClick={() => removeRow(index)}>
                  Remove
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Stack>
  );
};

export default AccountsManager;

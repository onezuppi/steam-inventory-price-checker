import { TextInput } from "@mantine/core";
import type { AccountInput } from "../../shared/types";

interface AccountFieldsProps {
  value: AccountInput;
  onChange: (value: AccountInput) => void;
}

const AccountFields = ({ value, onChange }: AccountFieldsProps) => (
  <>
    <TextInput
      label="Nickname"
      placeholder="main account"
      value={value.nickname}
      onChange={(event) => onChange({ ...value, nickname: event.currentTarget.value })}
    />
    <TextInput
      label="SteamID64"
      placeholder="7656119..."
      value={value.id64}
      onChange={(event) => onChange({ ...value, id64: event.currentTarget.value })}
    />
  </>
);

export default AccountFields;

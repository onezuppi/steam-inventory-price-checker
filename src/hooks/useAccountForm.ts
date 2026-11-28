import { useCallback, useState } from "react";
import { accountProblem } from "../../shared/accountRules";
import type { AccountInput } from "../../shared/types";
import { readableError } from "../lib/messages";

const EMPTY: AccountInput = { nickname: "", id64: "" };

/** State shared by the add and edit dialogs: the fields, the message and the busy flag. */
export const useAccountForm = () => {
  const [value, setValue] = useState<AccountInput>(EMPTY);
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const reset = useCallback((next: AccountInput = EMPTY) => {
    setValue(next);
    setError("");
  }, []);

  /** Runs a change and reports its failure. Resolves to whether it worked. */
  const run = async (task: () => Promise<void>): Promise<boolean> => {
    setIsBusy(true);
    try {
      await task();
      setError("");
      return true;
    } catch (failure) {
      setError(readableError(failure));
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  /** Checks the fields against a fresh read, so a stale on-screen list cannot mislead. */
  const checkedInput = async (originalId?: string): Promise<AccountInput> => {
    const input = { nickname: value.nickname.trim(), id64: value.id64.trim() };
    const problem = accountProblem(input, await window.electronAPI.getAccounts(), originalId);
    if (problem) {
      throw new Error(problem);
    }
    return input;
  };

  return { value, setValue, error, isBusy, reset, run, checkedInput };
};

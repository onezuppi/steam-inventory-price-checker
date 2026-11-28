import type { UpdateState } from "../../shared/types";

export interface UpdateView {
  text: string;
  action: "download" | "install" | null;
  label: string;
  disabled: boolean;
}

/** What the window says about an update, and the one thing the user can do about it. */
export const updateView = (state: UpdateState, scanBusy: boolean): UpdateView | null => {
  if (state.status === "none") {
    return null;
  }
  const { version } = state;
  if (state.status === "downloading") {
    return { text: `Downloading version ${version}...`, action: null, label: "", disabled: true };
  }
  if (state.status === "available") {
    const text = state.failed ? `Download failed. Version ${version} is available.` : `Version ${version} is available.`;
    return { text, action: "download", label: "Download update", disabled: false };
  }
  const text = scanBusy
    ? `Version ${version} can be installed after the scan.`
    : state.failed
      ? `Installation did not start. Version ${version} is downloaded.`
      : `Version ${version} is downloaded.`;
  return { text, action: "install", label: "Restart and install", disabled: scanBusy };
};

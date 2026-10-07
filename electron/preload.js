const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  getAccounts: () => ipcRenderer.invoke("get-accounts"),
  saveAccounts: (accounts) => ipcRenderer.invoke("save-accounts", accounts),
  startCollection: (targetIds) => ipcRenderer.invoke("start-collection", targetIds),
  getStats: () => ipcRenderer.invoke("get-stats"),
  getHistory: () => ipcRenderer.invoke("get-history"),
  getAccountItems: (id) => ipcRenderer.invoke("get-account-items", id),
  refreshAccountProfiles: (ids) => ipcRenderer.invoke("refresh-account-profiles", ids),
  onProgress: (callback) => {
    const listener = (event, frame) => callback(frame);
    ipcRenderer.on("collection-progress", listener);
    return () => {
      ipcRenderer.removeListener("collection-progress", listener);
    };
  },
});

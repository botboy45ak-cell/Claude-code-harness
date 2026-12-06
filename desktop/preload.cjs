const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "forgeDesktop",
  Object.freeze({
    copy: (text) => ipcRenderer.invoke("forge:copy", text),
    request: (payload) => ipcRenderer.invoke("forge:request", payload),
    instance: () => ipcRenderer.invoke("forge:instance"),
    connect: (config) => ipcRenderer.invoke("forge:connect", config),
    disconnect: () => ipcRenderer.invoke("forge:disconnect"),
    chooseFolder: () => ipcRenderer.invoke("forge:folder"),
  }),
);

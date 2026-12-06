import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  safeStorage,
  clipboard,
  Menu,
} from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { validateRemote, validateRoute } from "./policy.mjs";

app.setName("Forge");
const directory = path.dirname(fileURLToPath(import.meta.url));
let window,
  backend,
  localOrigin,
  remote = null,
  quitting = false;
const localToken = randomBytes(32).toString("hex");
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
else {
  app.on("second-instance", () => {
    window?.show();
    window?.focus();
  });
  app
    .whenReady()
    .then(launch)
    .catch((error) => {
      dialog.showErrorBox("Forge could not start", error.message);
      app.quit();
    });
}
function secureStorage() {
  return (
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== "linux" ||
      safeStorage.getSelectedStorageBackend() !== "basic_text")
  );
}
async function vaultKey() {
  if (!secureStorage()) return undefined;
  const target = path.join(app.getPath("userData"), "vault.key");
  try {
    return safeStorage.decryptString(await fs.readFile(target));
  } catch (e) {
    if (e.code !== "ENOENT")
      throw new Error(
        "Your OS keychain could not unlock Forge. Do not delete vault.key unless you intend to lose saved provider keys.",
      );
    const key = randomBytes(32).toString("hex");
    await fs.writeFile(target, safeStorage.encryptString(key), { mode: 0o600 });
    return key;
  }
}
async function launch() {
  const root = path.resolve(directory, "..");
  const data = app.getPath("userData");
  await fs.mkdir(data, { recursive: true });
  const backendRoot = app.isPackaged
    ? path.join(process.resourcesPath, "app.asar.unpacked")
    : root;
  const starter = path.join(
    app.getPath("documents"),
    "Forge Projects",
    "welcome",
  );
  await fs.mkdir(starter, { recursive: true });
  if (!(await fs.readdir(starter)).length)
    await fs.cp(path.join(root, "examples/starter"), starter, {
      recursive: true,
    });
  const key = await vaultKey();
  backend = spawn(
    process.execPath,
    [path.join(backendRoot, "server/index.mjs"), "--production"],
    {
      cwd: data,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        NODE_ENV: "production",
        PORT: "0",
        FORGE_BIND: "127.0.0.1",
        FORGE_DESKTOP: "1",
        FORGE_WORKSPACE: starter,
        FORGE_ALLOWED_ROOT: app.getPath("home"),
        FORGE_DATA_DIR: path.join(data, "state"),
        FORGE_ACCESS_TOKEN: localToken,
        ...(key ? { FORGE_VAULT_KEY: key } : {}),
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  let startupLog = "";
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () =>
        reject(new Error("The local runtime did not start within 30 seconds.")),
      30000,
    );
    backend.stdout.on("data", (chunk) => {
      startupLog += chunk.toString();
      const match = startupLog.match(/Forge is ready on port (\d+)/);
      if (match) {
        clearTimeout(timeout);
        localOrigin = `http://127.0.0.1:${match[1]}`;
        resolve();
      }
    });
    backend.stderr.on("data", (chunk) => {
      startupLog = (startupLog + chunk.toString()).slice(-12000);
    });
    backend.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    backend.on("exit", (code) => {
      clearTimeout(timeout);
      reject(
        new Error(`Local runtime exited (${code}). ${startupLog.slice(-1000)}`),
      );
      if (window && !quitting) {
        dialog.showErrorBox(
          "Local runtime stopped",
          "Close and restart Forge. Saved files and checkpoints remain on disk.",
        );
        window.close();
      }
    });
  });
  const trusted = (event) => {
    if (
      event.sender !== window?.webContents ||
      new URL(event.senderFrame.url).origin !== localOrigin ||
      event.senderFrame !== window.webContents.mainFrame
    )
      throw new Error("Untrusted desktop request.");
  };
  ipcMain.handle("forge:request", async (event, payload) => {
    trusted(event);
    const route = validateRoute(payload.path);
    const method = payload.method || "GET";
    if (!["GET", "POST", "DELETE"].includes(method))
      throw new Error("Method not supported.");
    const target = remote || { url: localOrigin, token: localToken };
    const response = await fetch(`${target.url}${route}`, {
      method,
      headers: {
        Authorization: `Bearer ${target.token}`,
        "Content-Type": "application/json",
        "X-Forge-Client": "ide",
      },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      ...(payload.body ? { body: JSON.stringify(payload.body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  });
  ipcMain.handle("forge:copy", (event, text) => {
    trusted(event);
    if (typeof text !== "string" || text.length > 2 * 1024 * 1024)
      throw new Error("Clipboard text is too large.");
    clipboard.writeText(text);
    return { ok: true };
  });
  ipcMain.handle("forge:instance", (event) => {
    trusted(event);
    return {
      mode: remote ? "remote" : "local",
      url: remote?.url,
      secureStorage: secureStorage(),
    };
  });
  ipcMain.handle("forge:connect", async (event, config) => {
    trusted(event);
    const url = validateRemote(config.url);
    if (typeof config.token !== "string" || config.token.length < 16)
      throw new Error(
        "Enter the remote host’s access token (at least 16 characters).",
      );
    const result = await fetch(`${url}/api/bootstrap`, {
      headers: { Authorization: `Bearer ${config.token}` },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok)
      throw new Error(
        `Remote host rejected the connection (${result.status}).`,
      );
    const bootstrap = await result.json();
    if (!bootstrap.authenticatedHost || !bootstrap.capabilities)
      throw new Error(
        "This host must enable FORGE_ACCESS_TOKEN and run a compatible Forge version.",
      );
    remote = { url, token: config.token };
    return { mode: "remote", url };
  });
  ipcMain.handle("forge:disconnect", (event) => {
    trusted(event);
    remote = null;
    return { mode: "local" };
  });
  ipcMain.handle("forge:folder", async (event) => {
    trusted(event);
    if (remote)
      throw new Error(
        "For remote workspaces, enter the path on the remote host.",
      );
    const result = await dialog.showOpenDialog(window, {
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });
  window = new BrowserWindow({
    title: "Forge",
    width: 1440,
    height: 940,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: "#1d2028",
    show: false,
    webPreferences: {
      preload: path.join(directory, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openLink(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== localOrigin) {
      event.preventDefault();
      openLink(url);
    }
  });
  window.webContents.session.setPermissionRequestHandler(
    (_contents, _permission, callback) => callback(false),
  );
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Forge",
        submenu: [{ role: "about" }, { type: "separator" }, { role: "quit" }],
      },
      {
        label: "Edit",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { type: "separator" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          { role: "selectAll" },
        ],
      },
      {
        label: "View",
        submenu: [
          { role: "reload" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { role: "togglefullscreen" },
        ],
      },
    ]),
  );
  window.once("ready-to-show", () => window.show());
  await window.loadURL(localOrigin);
}
function openLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:") shell.openExternal(url.href);
  } catch {}
}
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  quitting = true;
  backend?.kill("SIGTERM");
});

import React, { useState, useEffect } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  FileCode2,
  FolderOpen,
  Globe,
  HardDrive,
  History,
  Import,
  Download,
  Loader2,
  LockKeyhole,
  Monitor,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from "lucide-react";
import { api, copyText, platform } from "./transport";

export function CommandDialog({ Modal, boot, onClose, onStarted }) {
  const [command, setCommand] = useState("");
  const [approved, setApproved] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const android = boot.runtime === "android";
  return (
    <Modal
      title={android ? "Run a Termux snapshot" : "Run a workspace command"}
      subtitle="Commands only run after your explicit approval. Models cannot call this directly."
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setWorking(true);
          try {
            const job = await api("/commands", {
              method: "POST",
              body: { command, approved },
            });
            onStarted(job);
            onClose();
          } catch (e) {
            setError(e.message);
          } finally {
            setWorking(false);
          }
        }}
      >
        <div className="modal-body">
          <div className="notice warning">
            <AlertCircle size={18} />
            <p>
              {android
                ? "Forge sends a text-only copy of this project (up to 160 KB) to Termux. Commands run with Termux’s permissions, not inside a secure shell sandbox. New or changed text files return as proposals; deletions and binaries are not imported."
                : "This command runs as the host’s OS user and can change files, access the network, or launch other processes. It bypasses file-change review. Only run commands you understand in repositories you trust."}
            </p>
          </div>
          {!boot.capabilities?.commands && (
            <div className="notice">
              <LockKeyhole size={17} />
              <p>
                Execution is disabled on this host. Set{" "}
                <code>FORGE_ENABLE_COMMANDS=1</code> and restart a trusted
                runtime to opt in. The default is deliberately off.
              </p>
            </div>
          )}
          <label className="field-label" htmlFor="approved-command">
            Exact command{" "}
            <span>
              {android ? "Requires Termux + Python" : "Two-minute limit"}
            </span>
          </label>
          <textarea
            className="command-input"
            id="approved-command"
            placeholder={android ? "python -m unittest" : "npm test"}
            value={command}
            onChange={(e) => {
              setCommand(e.target.value);
              setApproved(false);
            }}
            maxLength={4000}
            required
          />
          <div className="command-presets">
            {(android
              ? ["python -m unittest", "node --version", "ls -la"]
              : ["npm test", "git status --short", "node --version"]
            ).map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => {
                  setCommand(c);
                  setApproved(false);
                }}
              >
                {c}
              </button>
            ))}
          </div>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
              required
            />{" "}
            I approve this exact command and understand its access.
          </label>
          <p className="fine-print">
            Workspace: <code>{boot.workspace}</code>
            <br />
            {android
              ? "Stopping Forge’s task stops waiting for the result; terminate the command in Termux if needed. Snapshot directories remain in Termux until you delete them."
              : "Checkpoint history only covers edits made through Forge’s file tools, not arbitrary shell changes. Back up your project first."}
          </p>
          {error && (
            <div className="error-box">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
        </div>
        <footer className="modal-footer">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="button primary"
            disabled={
              !approved ||
              !command.trim() ||
              working ||
              !boot.capabilities?.commands
            }
          >
            {working ? (
              <Loader2 size={15} className="spin" />
            ) : (
              <Terminal size={15} />
            )}{" "}
            Approve & run
          </button>
        </footer>
      </form>
    </Modal>
  );
}
export function RemoteDialog({ Modal, instance, onClose, onChanged }) {
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const desktop = platform() === "desktop";
  return (
    <Modal
      title="A workspace beyond this device"
      subtitle="Connect the desktop client to a Forge runtime you control."
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="howto">
          <span className="section-eyebrow">ON YOUR REMOTE COMPUTER</span>
          <p>
            <b>1.</b> Install Forge, build it, and start its production server.
          </p>
          <p>
            <b>2.</b> Set a long <code>FORGE_ACCESS_TOKEN</code> and a narrow{" "}
            <code>FORGE_ALLOWED_ROOT</code>.
          </p>
          <p>
            <b>3.</b> Use a trusted HTTPS reverse proxy, VPN, or private access
            gateway. Do not expose the development server.
          </p>
        </div>
        <div className="code-block">
          <code>
            npm install
            <br />
            npm run build
            <br />
            npm start
          </code>
        </div>
        <p className="fine-print">
          Set secrets in the host environment or its private .env file before
          starting. Use docs/REMOTE.md for the reverse-proxy example. Forge does
          not provide hosting, TLS certificates, user accounts, or a relay.
        </p>
        {desktop ? (
          instance?.mode === "remote" ? (
            <>
              <div className="detection">
                <Globe size={18} />
                <div>
                  <strong>Remote host connected</strong>
                  <p>{instance.url}</p>
                </div>
              </div>
              <div className="notice">
                <ShieldCheck size={17} />
                <p>
                  Returning to this device clears the remote token from desktop
                  memory. Work already running on the remote host continues
                  there.
                </p>
              </div>
              <button
                className="button primary remote-disconnect"
                disabled={working}
                onClick={async () => {
                  setWorking(true);
                  try {
                    await window.forgeDesktop.disconnect();
                    await onChanged();
                    onClose();
                  } catch (e) {
                    setError(e.message);
                  } finally {
                    setWorking(false);
                  }
                }}
              >
                <Monitor size={15} />
                Return to this device
              </button>
            </>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setWorking(true);
                setError("");
                try {
                  await window.forgeDesktop.connect({ url, token });
                  await onChanged();
                  onClose();
                } catch (e) {
                  setError(e.message);
                } finally {
                  setWorking(false);
                }
              }}
            >
              <label className="field-label" htmlFor="remote-host">
                HTTPS host
              </label>
              <input
                className="input"
                id="remote-host"
                type="url"
                placeholder="https://forge.your-domain.example"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
              <label className="field-label" htmlFor="remote-token">
                Host access token <span>Desktop memory only</span>
              </label>
              <input
                className="input"
                id="remote-token"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                autoComplete="off"
                minLength={16}
                required
              />
              <div className="notice warning">
                <AlertCircle size={16} />
                <p>
                  Only connect to a host you trust. Files, API credentials
                  entered in remote mode, and commands are handled by that host.
                  Forge will not copy your local provider keys or conversation
                  there.
                </p>
              </div>
              <button
                className="button primary remote-disconnect"
                disabled={working}
              >
                {working ? (
                  <Loader2 className="spin" size={15} />
                ) : (
                  <Globe size={15} />
                )}{" "}
                Verify & connect
              </button>
            </form>
          )
        ) : (
          <div className="notice">
            <Monitor size={17} />
            <p>
              This remote-host switch is available in the packaged desktop
              client. In a browser you can open the host’s own HTTPS address and
              enter its token instead. Android’s primary runtime is independent
              and on-device.
            </p>
          </div>
        )}
        {error && (
          <div className="error-box">
            <AlertCircle size={16} />
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
export function DeviceDialog({ Modal, onClose, notify }) {
  const [working, setWorking] = useState(false);
  const android = platform() === "android";
  return (
    <Modal
      title="A workspace in your pocket"
      subtitle="Independent Android files, API agents, and optional Termux tools."
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="notice">
          <Smartphone size={18} />
          <p>
            {android
              ? "Your projects live in Forge’s private on-device storage. Export a ZIP regularly: uninstalling Forge deletes this storage."
              : "These tools are available inside the native Android build, not this browser preview. The Android runtime does not require a desktop or Forge server."}
          </p>
        </div>
        <div className="device-actions">
          {[
            ["import", Import, "Import project ZIP"],
            ["export", Download, "Export current project"],
          ].map(([action, Icon, label]) => (
            <button
              key={action}
              className="button secondary"
              disabled={!android || working}
              onClick={async () => {
                setWorking(true);
                try {
                  await api(`/device/${action}`, { method: "POST", body: {} });
                } catch (e) {
                  notify(e.message);
                } finally {
                  setWorking(false);
                }
              }}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
        <div className="howto">
          <span className="section-eyebrow">OPTIONAL TERMUX SETUP</span>
          <p>
            <b>1.</b> Install a compatible official Termux build (package{" "}
            <code>com.termux</code>) from its official distribution channels,
            then open it once.
          </p>
          <p>
            <b>2.</b> In Termux, install Python and any tools your project
            needs.
          </p>
          <div className="code-block">
            <code>
              pkg update
              <br />
              pkg install python nodejs git
              <br />
              mkdir -p ~/.termux
              <br />
              echo 'allow-external-apps=true' &gt;&gt;
              ~/.termux/termux.properties
              <br />
              termux-reload-settings
            </code>
          </div>
          <p>
            <b>3.</b> Grant Forge the Termux command permission when prompted.
            Use <strong>Run command</strong> and review the exact command.
          </p>
          <p>
            <b>4.</b> Review returned text-file proposals before applying them
            to your on-device project.
          </p>
        </div>
        <div className="notice warning">
          <AlertCircle size={17} />
          <p>
            External command access gives Forge permission to ask Termux to run
            approved commands. Protect both apps. This integration has size and
            timeout limits and requires real-device validation; no Node/Python
            runtime or offline model is bundled into the APK.
          </p>
        </div>
      </div>
    </Modal>
  );
}
export function CheckpointsDialog({
  Modal,
  file,
  dirty,
  onClose,
  onRestored,
  notify,
}) {
  const [versions, setVersions] = useState(null);
  const [selected, setSelected] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api(`/versions${file ? `?path=${encodeURIComponent(file.path)}` : ""}`)
      .then(setVersions)
      .catch((e) => setError(e.message));
  }, [file?.path]);
  const choose = async (version) => {
    setWorking(true);
    setError("");
    try {
      let current = null;
      try {
        current = (await api(`/file?path=${encodeURIComponent(version.path)}`))
          .content;
      } catch (e) {
        if (e.status !== 404) throw e;
      }
      setBaseline(current);
      setSelected(version);
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  };
  return (
    <Modal
      title="A little room to undo"
      subtitle={
        file
          ? `Saved versions of ${file.path}`
          : "The last 40 file checkpoints in this workspace."
      }
      wide
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="notice">
          <History size={17} />
          <p>
            Checkpoints capture the previous content when Forge saves or
            approves an existing file. They are stored privately on the runtime.
            External CLI, MCP, or shell changes are not automatically
            checkpointed.
          </p>
        </div>
        {versions === null && !error && (
          <div className="inline-loading">
            <Loader2 className="spin" size={17} />
            Loading checkpoints…
          </div>
        )}
        {versions?.length === 0 && (
          <div className="empty-state">
            <History size={25} />
            <h3>Your next save starts the timeline.</h3>
            <p>No checkpoints for this file yet.</p>
          </div>
        )}
        <div className="checkpoint-list">
          {versions?.map((v) => (
            <button
              key={v.id}
              className={selected?.id === v.id ? "selected" : ""}
              onClick={() => choose(v)}
              disabled={working}
            >
              <FileCode2 size={14} />
              <strong>{v.path}</strong>
              <time>{new Date(v.created).toLocaleString()}</time>
              <ChevronRight size={13} />
            </button>
          ))}
        </div>
        {selected && (
          <>
            <div className="code-heading">
              <span>
                Checkpoint content · replacing the current file requires
                confirmation
              </span>
            </div>
            <pre className="checkpoint-code">{selected.content}</pre>
          </>
        )}
        {error && (
          <div className="error-box">
            <AlertCircle size={15} />
            {error}
          </div>
        )}
      </div>
      <footer className="modal-footer">
        <span>
          {dirty
            ? "Save or discard your editor changes first."
            : "The current file is checkpointed before restoring."}
        </span>
        <button
          className="button primary"
          disabled={!selected || working || dirty}
          onClick={async () => {
            setWorking(true);
            setError("");
            try {
              const result = await api(`/versions/${selected.id}/restore`, {
                method: "POST",
                body: { expected: baseline },
              });
              onRestored(result);
              notify(`Restored ${result.path}`);
              onClose();
            } catch (e) {
              setError(e.message);
            } finally {
              setWorking(false);
            }
          }}
        >
          <History size={14} />
          Restore version
        </button>
      </footer>
    </Modal>
  );
}
export function PaletteDialog({ Modal, files, onFile, onAction, onClose }) {
  const [query, setQuery] = useState("");
  const flatten = (nodes) =>
    nodes.flatMap((n) => (n.type === "file" ? [n] : flatten(n.children || [])));
  const filtered = flatten(files)
    .filter((f) => f.path.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 25);
  const actions = [
    ["newFile", "Create a new file"],
    ["folder", "Open a project folder"],
    ["command", "Run an approved command"],
    ["checkpoints", "Browse file checkpoints"],
    ["remote", "Connect a remote host"],
    ["device", "Android device tools"],
  ].filter(([, text]) => text.toLowerCase().includes(query.toLowerCase()));
  return (
    <Modal
      title="Find your next move"
      subtitle="Search workspace files and actions."
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="input-icon">
          <Search size={17} />
          <input
            aria-label="Search files and actions"
            placeholder="A file name, or something to do…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="palette-results">
          {actions.map(([key, title]) => (
            <button key={key} onClick={() => onAction(key)}>
              <ArrowRight size={14} />
              <span>{title}</span>
              <span>Action</span>
            </button>
          ))}
          {filtered.map((f) => (
            <button
              key={f.path}
              onClick={() => {
                onFile(f);
                onClose();
              }}
            >
              <FileCode2 size={14} />
              <span>{f.path}</span>
              <span>File</span>
            </button>
          ))}
          {!actions.length && !filtered.length && (
            <p>No matches. Try a different name.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

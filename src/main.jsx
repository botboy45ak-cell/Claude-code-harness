import React, { useState, useEffect, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Command,
  Copy,
  Cpu,
  ExternalLink,
  FileCode2,
  FilePlus2,
  FileText,
  Files,
  Folder,
  FolderOpen,
  GitBranch,
  HardDrive,
  HelpCircle,
  History,
  KeyRound,
  Layers3,
  Loader2,
  LockKeyhole,
  MessageCircle,
  MoreHorizontal,
  PanelLeftClose,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Unplug,
  X,
  Zap,
  Circle,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Send,
  Download,
  Eye,
  Pencil,
  Globe,
  Monitor,
  Server,
  Trash2,
} from "lucide-react";
import "./styles.css";
import { api, copyText, platform } from "./transport";
import PlatformCenter from "./PlatformCenter";
import { TeamControls, TeamTimeline } from "./AgentTeam";
import ConnectorCenter from "./ConnectorCenter";
import ChatAttachments from "./ChatAttachments";
import {
  CommandDialog,
  RemoteDialog,
  DeviceDialog,
  CheckpointsDialog,
  PaletteDialog,
} from "./WorkspaceTools";

const definitions = {
  terminal: { name: "Approved command", short: "›_", color: "router" },
  openrouter: {
    name: "OpenRouter",
    short: "OR",
    color: "router",
    model: "openrouter/free",
    url: "https://openrouter.ai/settings/keys",
  },
  anthropic: {
    name: "Anthropic",
    short: "A",
    color: "anthropic",
    model: "claude-sonnet-4-5",
    url: "https://console.anthropic.com/settings/keys",
  },
  openai: {
    name: "OpenAI",
    short: "◎",
    color: "openai",
    model: "gpt-4.1",
    url: "https://platform.openai.com/api-keys",
  },
  claude: { name: "Claude Code", short: "✳", color: "anthropic" },
  antigravity: { name: "Antigravity", short: "Λ", color: "antigravity" },
  mcp: { name: "Claude via MCP", short: "✳", color: "anthropic" },
  manual: { name: "Manual handoff", short: "↗", color: "manual" },
  ollama: { name: "Ollama", short: "ö", color: "ollama", model: "qwen3:8b" },
};
const categories = [
  {
    id: "api",
    label: "Bring your API key",
    subtitle: "A direct line to your favorite models.",
    icon: KeyRound,
    tag: "MOST FLEXIBLE",
    providers: ["openrouter", "anthropic", "openai"],
    features: "OpenRouter, Anthropic, OpenAI",
    description:
      "Choose a provider, add your key, and build. You stay in control of the model and the spend.",
  },
  {
    id: "cli",
    label: "Connect a coding agent",
    subtitle: "Your existing agent. A new workspace.",
    icon: Terminal,
    tag: "USE WHAT YOU HAVE",
    providers: ["claude", "antigravity"],
    features: "Claude Code · Antigravity",
    description:
      "Put an officially installed coding CLI to work. No separate model API key needed in Forge.",
  },
  {
    id: "mcp",
    label: "Use the Claude app",
    subtitle: "Let Claude work with your local files.",
    icon: MessageCircle,
    tag: "NO API KEY",
    providers: ["mcp", "manual"],
    features: "Claude Desktop · Manual handoff",
    description:
      "Connect through MCP where supported, or copy tasks and changes manually with your existing account.",
  },
  {
    id: "local",
    label: "Keep it local",
    subtitle: "Your machine. Your models. Your rules.",
    icon: HardDrive,
    tag: "LOCAL & PRIVATE",
    providers: ["ollama"],
    features: "Ollama · OpenAI-compatible local API",
    description:
      "Run a local coding model with Ollama. No per-token bill; suitable hardware is required.",
  },
];
function Mark({ small = false }) {
  return (
    <div className={`forge-mark ${small ? "small" : ""}`}>
      <span />
      <span />
      <span />
    </div>
  );
}
function ProviderLogo({ provider, small = false }) {
  const p = definitions[provider];
  return (
    <span className={`provider-logo ${p.color} ${small ? "small" : ""}`}>
      {p.short}
    </span>
  );
}
function Modal({ title, subtitle, onClose, children, wide = false }) {
  const ref = useRef();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const el = ref.current;
    (
      el?.querySelector(
        "input:not(:disabled),textarea:not(:disabled),select:not(:disabled)",
      ) || el?.querySelector("button")
    )?.focus();
    const listener = (event) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key === "Tab") {
        const items = [
          ...el.querySelectorAll(
            "button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href]",
          ),
        ];
        if (!items.length) return;
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items.at(-1).focus();
        } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
          event.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener("keydown", listener);
    return () => {
      document.removeEventListener("keydown", listener);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`modal ${wide ? "wide" : ""}`}
      >
        <header className="modal-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={19} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
function CopyButton({ text, label = "Copy", onError }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="button small secondary"
      onClick={async () => {
        try {
          await copyText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          onError?.(
            "Clipboard is unavailable. Select and copy the text manually.",
          );
        }
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}{" "}
      {copied ? "Copied" : label}
    </button>
  );
}
function ConnectionModal({ category, boot, onClose, onAdd, notify }) {
  const item = categories.find((c) => c.id === category);
  const [provider, setProvider] = useState(
    boot?.runtime === "android" && category === "mcp"
      ? "manual"
      : item.providers[0],
  );
  const [key, setKey] = useState("");
  const [model, setModel] = useState(definitions[provider].model || "");
  const [url, setUrl] = useState("http://127.0.0.1:11434/v1");
  const [busy, setBusy] = useState(false);
  const [agents, setAgents] = useState(null);
  const [error, setError] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [remember, setRemember] = useState(false);
  const [mcpWrite, setMcpWrite] = useState(false);
  const config = JSON.stringify(
    {
      mcpServers: {
        forge: {
          command: "node",
          args: [`${boot.serverLocation}/server/mcp.mjs`],
          env: {
            FORGE_WORKSPACE: boot.workspace,
            ...(mcpWrite ? { FORGE_MCP_WRITE: "1" } : {}),
          },
        },
      },
    },
    null,
    2,
  );
  const check = async () => {
    setAgents(null);
    try {
      setAgents(await api("/agents"));
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    if (category === "cli") check();
  }, [category]);
  const pick = (value) => {
    setProvider(value);
    setModel(definitions[value].model || "");
    setKey("");
    setError("");
  };
  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api("/connections", {
        method: "POST",
        body: {
          provider,
          apiKey: key,
          model,
          remember,
          url: category === "local" ? url : undefined,
        },
      });
      onAdd(data.connections, provider);
      notify(data.message);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={item.label}
      subtitle={item.subtitle}
      onClose={onClose}
      wide={category === "mcp"}
    >
      <form onSubmit={add}>
        <div className="modal-body">
          <div className="provider-choices">
            {item.providers
              .filter((p) => boot?.runtime !== "android" || p !== "mcp")
              .map((p) => (
                <button
                  type="button"
                  key={p}
                  className={`provider-choice ${provider === p ? "active" : ""}`}
                  aria-label={definitions[p].name}
                  onClick={() => pick(p)}
                >
                  <ProviderLogo provider={p} small />
                  {definitions[p].name}
                  {provider === p && <Check size={14} />}
                </button>
              ))}
          </div>
          {category === "api" && (
            <>
              <div className="howto">
                <span className="section-eyebrow">THE QUICK SETUP</span>
                <p>
                  <b>1.</b> Create an account with {definitions[provider].name}.
                </p>
                <p>
                  <b>2.</b> Generate an API key in its dashboard.{" "}
                  <a
                    href={definitions[provider].url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Get a key <ArrowUpRight size={12} />
                  </a>
                </p>
                <p>
                  <b>3.</b> Paste it below and choose a tool-capable model.
                </p>
              </div>
              <label className="field-label" htmlFor="api-key">
                API key{" "}
                <span>
                  {remember ? "Encrypted on this runtime" : "Session only"}
                </span>
              </label>
              <div className="input-icon">
                <KeyRound size={16} />
                <input
                  id="api-key"
                  type={showKey ? "text" : "password"}
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder={
                    provider === "openrouter" ? "sk-or-v1-…" : "sk-…"
                  }
                  required
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={showKey ? "Hide key" : "Show key"}
                  onClick={() => setShowKey(!showKey)}
                >
                  <Eye size={15} />
                </button>
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={remember}
                  disabled={!boot.capabilities?.vault}
                  onChange={(e) => setRemember(e.target.checked)}
                />{" "}
                Remember key using encrypted storage{" "}
                {!boot.capabilities?.vault && "(not configured on this host)"}
              </label>
              <label className="field-label" htmlFor="model">
                Model ID
              </label>
              <input
                id="model"
                className="input"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
              />
              <div className="notice">
                <ShieldCheck size={17} />
                <p>
                  {provider === "openrouter"
                    ? "OpenRouter may offer free model routes with quotas and variable availability. An account and API key are still required. Choose a route that supports tools."
                    : "API usage is billed separately from consumer chat subscriptions. Check pricing and set a spending limit with your provider."}
                </p>
              </div>
              <p className="fine-print">
                Saving adds the configuration. Your first task verifies
                credentials and model compatibility. Session-only keys are
                cleared when the runtime restarts. Encrypted storage requires an
                OS keychain (desktop), Android Keystore, or a server vault key.
              </p>
            </>
          )}
          {category === "cli" && (
            <>
              <div className="detection">
                <div
                  className={`detection-dot ${agents?.[provider]?.installed ? "green" : ""}`}
                />
                <div>
                  <strong>
                    {!agents
                      ? "Checking this machine…"
                      : agents[provider].installed
                        ? `${definitions[provider].name} detected`
                        : `${definitions[provider].name} not found`}
                  </strong>
                  <p>
                    {agents?.[provider]?.version ||
                      "The CLI must be installed on the machine running Forge."}
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  title="Check again"
                  onClick={check}
                >
                  <RefreshCw size={15} />
                </button>
              </div>
              <div className="howto">
                <span className="section-eyebrow">
                  CONNECT YOUR EXISTING AGENT
                </span>
                <p>
                  <b>1.</b> Install the official{" "}
                  <a
                    href={
                      provider === "claude"
                        ? "https://code.claude.com/docs/en/overview"
                        : "https://antigravity.google/docs/cli/"
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    {definitions[provider].name} CLI <ArrowUpRight size={12} />
                  </a>
                  .
                </p>
                <p>
                  <b>2.</b> Open a terminal and sign in with your own account.
                </p>
                <p>
                  <b>3.</b> Restart Forge if your system PATH changed, then
                  check again.
                </p>
              </div>
              <div className="code-block">
                <code>
                  {provider === "claude"
                    ? "claude --version\nclaude"
                    : "agy --version\nagy"}
                </code>
              </div>
              <div className="notice warning">
                <AlertCircle size={17} />
                <p>
                  {provider === "claude"
                    ? "This version launches Claude Code in read-only planning mode. It can inspect and suggest changes; use the editor or an API connection to apply files."
                    : "Antigravity follows its own installed permission settings and may edit files directly. Forge cannot intercept those changes. You will confirm each launch."}{" "}
                  Your account’s usage limits still apply.
                </p>
              </div>
            </>
          )}
          {category === "mcp" && provider === "mcp" && (
            <>
              <div className="howto">
                <span className="section-eyebrow">
                  CLAUDE IS THE BRAIN. FORGE IS THE TOOLBOX.
                </span>
                <p>
                  <b>1.</b> Run Forge on the computer containing your project.
                </p>
                <p>
                  <b>2.</b> Add this entry to Claude Desktop’s MCP server
                  configuration.
                </p>
                <p>
                  <b>3.</b> Restart Claude Desktop and enable the Forge tools.
                  Ask Claude to inspect your project.
                </p>
              </div>
              <div className="code-heading">
                <span>Claude Desktop · MCP configuration</span>
                <CopyButton text={config} onError={notify} />
              </div>
              <pre className="code-block mcp-code">{config}</pre>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={mcpWrite}
                  onChange={(e) => setMcpWrite(e.target.checked)}
                />{" "}
                Enable immediate file writes through MCP
              </label>
              <div className="notice">
                <ShieldCheck size={17} />
                <p>
                  {mcpWrite
                    ? "Writes bypass Forge’s proposal review. Require approval in Claude before each write."
                    : "Read-only by default. Enable writes only if you trust the MCP client’s approval controls."}{" "}
                  This is a local stdio server, not a remote connector for
                  Claude on the web.
                </p>
              </div>
              <p className="fine-print">
                MCP support and access depend on your Claude client and plan; a
                free account is not guaranteed to support this setup. Adding
                this connection saves a guide, not a live connection. A hosted
                preview’s paths are not paths on your computer.
              </p>
            </>
          )}
          {category === "mcp" && provider === "manual" && (
            <>
              <div className="manual-illustration">
                <MessageCircle size={30} />
                <span>↔</span>
                <Mark />
              </div>
              <div className="howto">
                <span className="section-eyebrow">
                  A SIMPLE, NO-INTEGRATION FALLBACK
                </span>
                <p>
                  <b>1.</b> Write a task in Forge and copy the handoff prompt.
                </p>
                <p>
                  <b>2.</b> Paste it into the regular Claude app, or another
                  chat app.
                </p>
                <p>
                  <b>3.</b> Copy the suggested code into the Forge editor and
                  save.
                </p>
              </div>
              <div className="notice">
                <MessageCircle size={17} />
                <p>
                  Works without an API key or coding CLI. This is manual
                  copy-and-paste, not autonomous editing. Your chat app’s
                  free-tier limits and terms still apply.
                </p>
              </div>
            </>
          )}
          {category === "local" && (
            <>
              <div className="howto">
                <span className="section-eyebrow">
                  YOUR OWN LITTLE MODEL ENGINE
                </span>
                <p>
                  <b>1.</b>{" "}
                  {boot?.runtime === "android" ? (
                    "Provide an Android-compatible model service on this device. No inference engine is bundled. Desktop Ollama is not assumed to run on Android."
                  ) : (
                    <>
                      Install{" "}
                      <a
                        href="https://ollama.com/download"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ollama <ArrowUpRight size={12} />
                      </a>{" "}
                      on the machine running Forge.
                    </>
                  )}
                </p>
                <p>
                  <b>2.</b> Download a coding model and start the local service.
                </p>
                <p>
                  <b>3.</b> Connect its OpenAI-compatible endpoint below.
                </p>
              </div>
              {boot?.runtime !== "android" && (
                <div className="code-block">
                  <code>
                    ollama pull qwen3:8b
                    <br />
                    ollama serve
                  </code>
                </div>
              )}
              <label className="field-label" htmlFor="local-url">
                Local endpoint <span>Server-side, not your browser</span>
              </label>
              <input
                id="local-url"
                className="input mono"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
              <label className="field-label" htmlFor="local-model">
                Installed model ID
              </label>
              <input
                id="local-model"
                className="input"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
              />
              <div className="notice">
                <HardDrive size={17} />
                <p>
                  No hosted per-token fee. Model downloads, storage,
                  electricity, and hardware are your responsibility. The
                  selected model must support tool calling; capabilities vary.
                </p>
              </div>
            </>
          )}
          {error && (
            <div className="error-box">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
        </div>
        <footer className="modal-footer">
          <span>
            <LockKeyhole size={13} /> Your keys. Your control.
          </span>
          <button
            className="button primary"
            disabled={
              busy || (category === "cli" && !agents?.[provider]?.installed)
            }
            type="submit"
          >
            {busy ? <Loader2 className="spin" size={15} /> : <Plus size={15} />}{" "}
            {provider === "mcp"
              ? "Save MCP guide"
              : provider === "manual"
                ? "Enable manual handoff"
                : "Add connection"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function App() {
  const [boot, setBoot] = useState(null);
  const [page, setPage] = useState("setup");
  const [connections, setConnections] = useState([]);
  const [active, setActive] = useState("");
  const [category, setCategory] = useState(null);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState("");
  const [startupError, setStartupError] = useState("");
  const [token, setToken] = useState("");
  const [files, setFiles] = useState([]);
  const [file, setFile] = useState(null);
  const [text, setText] = useState("");
  const [original, setOriginal] = useState("");
  const [tabs, setTabs] = useState([]);
  const [loadingFile, setLoadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [job, setJob] = useState(null);
  const [folderPath, setFolderPath] = useState("");
  const [newPath, setNewPath] = useState("");
  const [filter, setFilter] = useState("");
  const [activities, setActivities] = useState([]);
  const [showOutput, setShowOutput] = useState(false);
  const [previewProposal, setPreviewProposal] = useState(null);
  const [sidebar, setSidebar] = useState(true);
  const [mobilePane, setMobilePane] = useState("code");
  const [teamEnabled, setTeamEnabled] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [instance, setInstance] = useState({ mode: "local" });
  const [taskHistory, setTaskHistory] = useState([]);
  const [git, setGit] = useState(null);
  const [working, setWorking] = useState(false);
  const messagesEnd = useRef();
  const openSequence = useRef(0);
  const notify = useCallback((message) => setToast(message), []);
  const dirty = text !== original;
  const running = job?.status === "running";
  const selected = connections.find((c) => c.id === active);
  const log = useCallback(
    (message) =>
      setActivities((prev) => [
        ...prev,
        { time: new Date().toLocaleTimeString(), message },
      ]),
    [],
  );
  const loadFiles = useCallback(async () => {
    try {
      setFiles(await api("/files"));
    } catch (error) {
      notify(error.message);
    }
  }, [notify]);
  const start = async () => {
    try {
      const data = await api("/bootstrap");
      setBoot(data);
      setConnections(data.connections);
      setActive(data.connections.find((c) => !c.needsKey)?.id || "");
      setFolderPath(data.workspace);
      setStartupError("");
      if (data.storageWarning) notify(data.storageWarning);
      if (window.forgeDesktop)
        setInstance(await window.forgeDesktop.instance());
      await loadFiles();
      const history = await api("/jobs");
      setTaskHistory(history);
      const current = history.find((j) => j.status === "running");
      setJob(current || null);
      setMessages(
        history
          .slice()
          .reverse()
          .flatMap((j) => [
            { role: "user", content: j.prompt || "Recovered task" },
            ...(j.status === "running"
              ? []
              : [
                  {
                    role: "assistant",
                    content: j.output || "",
                    error: j.error,
                    job: j,
                  },
                ]),
          ]),
      );
      log(`Workspace ready: ${data.workspace}`);
    } catch (error) {
      setStartupError(error.message);
      if (error.status === 401) setModal("token");
    }
  };
  useEffect(() => {
    start();
    const changed = () => {
      setAttachments([]);
      setFile(null);
      setTabs([]);
      setText("");
      setOriginal("");
      start();
    };
    const deviceResult = (e) => notify(e.detail);
    window.addEventListener("forge:workspace", changed);
    window.addEventListener("forge:device-result", deviceResult);
    return () => {
      window.removeEventListener("forge:workspace", changed);
      window.removeEventListener("forge:device-result", deviceResult);
    };
  }, []);
  useEffect(() => {
    if (boot?.runtime !== "android") return;
    const timer = setInterval(() => {
      api("/jobs")
        .then(setTaskHistory)
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [boot?.runtime]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 6000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useEffect(() => {
    if (!running) return;
    let stopped = false;
    let timer;
    const poll = async () => {
      try {
        const data = await api(`/jobs/${job.id}`);
        if (stopped) return;
        setJob(data);
        if (data.status !== "running") {
          setMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              content:
                data.output ||
                (data.status === "error" ? "" : "Task finished."),
              error: data.error,
              job: data,
            },
          ]);
          log(
            `${definitions[data.provider]?.name || "Agent"}: task ${data.status}`,
          );
          setTaskHistory(await api("/jobs"));
          setConnections((await api("/bootstrap")).connections);
          await loadFiles();
        } else timer = setTimeout(poll, 900);
      } catch (error) {
        if (!stopped) {
          setJob((prev) => ({
            ...prev,
            status: "error",
            error: error.message,
          }));
          notify(error.message);
        }
      }
    };
    timer = setTimeout(poll, 500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [job?.id, running, loadFiles, log, notify]);
  useEffect(() => {
    document.querySelector(".main-area")?.scrollTo({ top: 0 });
  }, [page]);
  useEffect(() => {
    messagesEnd.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [messages.length, job?.output]);
  useEffect(() => {
    const before = (event) => {
      if (dirty || running) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [dirty, running]);
  const save = useCallback(async () => {
    if (!file || file.binary || saving || running) return;
    setSaving(true);
    try {
      await api("/file", {
        method: "POST",
        body: { path: file.path, content: text, expected: original },
      });
      setOriginal(text);
      notify(`Saved ${file.path}`);
      log(`Saved ${file.path}`);
      await loadFiles();
    } catch (error) {
      notify(error.message);
    } finally {
      setSaving(false);
    }
  }, [file, saving, running, text, original, notify, log, loadFiles]);
  useEffect(() => {
    const keydown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "s") {
        event.preventDefault();
        save();
      }
      if ((event.metaKey || event.ctrlKey) && event.key === ",") {
        event.preventDefault();
        setPage("connections");
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setModal("palette");
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "e") {
        event.preventDefault();
        setPage("editor");
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [save]);
  const openFile = async (node) => {
    if (saving) {
      notify("Wait for the current save to finish.");
      return;
    }
    if (
      dirty &&
      !window.confirm("Discard your unsaved changes and open another file?")
    )
      return;
    const sequence = ++openSequence.current;
    setLoadingFile(true);
    try {
      const data = await api(`/file?path=${encodeURIComponent(node.path)}`);
      if (sequence !== openSequence.current) return;
      setMobilePane("code");
      setFile({
        ...node,
        binary: data.binary || false,
        size: data.size,
        notice: data.notice,
      });
      setText(data.content);
      setOriginal(data.content);
      setTabs((prev) =>
        prev.some((t) => t.path === node.path) ? prev : [...prev, node],
      );
      setPage("editor");
    } catch (error) {
      if (sequence === openSequence.current) notify(error.message);
    } finally {
      if (sequence === openSequence.current) setLoadingFile(false);
    }
  };
  const addConnections = (next, chosen) => {
    setConnections(next);
    setActive(chosen || next[0]?.id || "");
    log("Connection configuration updated");
  };
  const openWorkspace = async (event) => {
    event.preventDefault();
    if (
      dirty &&
      !window.confirm("Discard your unsaved changes and switch folders?")
    )
      return;
    setWorking(true);
    try {
      const data = await api("/workspace", {
        method: "POST",
        body: { path: folderPath },
      });
      setBoot((prev) => ({ ...prev, ...data }));
      setFile(null);
      setText("");
      setOriginal("");
      setTabs([]);
      setMessages([]);
      setJob(null);
      setPage("editor");
      setModal(null);
      await loadFiles();
      log(`Opened workspace: ${data.workspace}`);
      notify("Workspace opened");
    } catch (error) {
      notify(error.message);
    } finally {
      setWorking(false);
    }
  };
  const createFile = async (event) => {
    event.preventDefault();
    setWorking(true);
    try {
      await api("/file", {
        method: "POST",
        body: { path: newPath, content: "", expected: null },
      });
      setModal(null);
      await loadFiles();
      await openFile({
        name: newPath.split("/").pop(),
        path: newPath,
        type: "file",
      });
      log(`Created ${newPath}`);
      setNewPath("");
    } catch (error) {
      notify(error.message);
    } finally {
      setWorking(false);
    }
  };
  const handoff = () =>
    `You are helping me work on a local project in Forge.\nTask: ${prompt || "Help me improve this project."}\n${file ? `\nCurrent file: ${file.path}\n\`\`\`\n${text}\n\`\`\`\n` : "\nAsk me which files you need to inspect.\n"}\nReturn complete updated file contents with file paths. I will review and save changes manually. Do not claim to have edited my files or run commands.`;
  const submitTask = async (approveExternal = false) => {
    if (!prompt.trim() || running) return;
    if (!selected) {
      notify(
        "Add a connection before starting an agent task. You can still edit files manually.",
      );
      setPage("connections");
      return;
    }
    if (selected.needsKey) {
      notify(
        "Re-enter your API key in Connections. Session-only keys are cleared on restart.",
      );
      setCategory("api");
      return;
    }
    if (selected.kind === "manual" || selected.kind === "mcp") {
      setModal("handoff");
      return;
    }
    if (dirty) {
      notify("Save or discard your editor changes before starting a task.");
      return;
    }
    if (selected.kind === "cli" && !approveExternal) {
      setModal("external");
      return;
    }
    setWorking(true);
    try {
      const data = await api("/jobs", {
        method: "POST",
        body: {
          connection: active,
          prompt,
          approveExternal,
          team: { enabled: teamEnabled, members: teamMembers },
          attachments,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        },
      });
      setMessages((prev) => [...prev, { role: "user", content: prompt }]);
      setJob(data);
      setPrompt("");
      setAttachments([]);
      setModal(null);
      log(`Started task with ${selected.name}`);
    } catch (error) {
      notify(error.message);
    } finally {
      setWorking(false);
    }
  };
  const review = async (jobId, proposalId, action) => {
    setWorking(true);
    try {
      const updated = await api(`/jobs/${jobId}/proposals/${proposalId}`, {
        method: "POST",
        body: { action },
      });
      setMessages((prev) =>
        prev.map((m) => (m.job?.id === jobId ? { ...m, job: updated } : m)),
      );
      if (job?.id === jobId) setJob(updated);
      setPreviewProposal(null);
      setTaskHistory(await api("/jobs"));
      await loadFiles();
      if (action === "approve") {
        const p = updated.proposals.find((p) => p.id === proposalId);
        if (file?.path === p.path && !dirty) {
          setText(p.content);
          setOriginal(p.content);
        }
        log(`Approved ${p.path}`);
        notify(`Saved ${p.path}`);
      }
    } catch (error) {
      notify(error.message);
    } finally {
      setWorking(false);
    }
  };
  const enterEditor = () => {
    setPage("editor");
    setMobilePane("code");
    if (!file && files.length) {
      const first =
        files.find((f) => f.name === "README.md") ||
        files.find((f) => f.type === "file");
      if (first) openFile(first);
    }
  };
  const connectionCards = (
    <div className="connection-grid">
      {categories.map((c) => {
        const count = connections.filter((p) =>
          c.providers.includes(p.provider),
        ).length;
        return (
          <button
            key={c.id}
            className={`connection-card ${count ? "connected" : ""}`}
            onClick={() =>
              boot?.runtime === "android" && c.id === "cli"
                ? setModal("device")
                : setCategory(c.id)
            }
          >
            <div className="card-top">
              <span className={`category-icon ${c.id}`}>
                <c.icon size={21} strokeWidth={1.7} />
              </span>
              <span className={`card-tag ${count ? "is-added" : ""}`}>
                {count ? (
                  <>
                    <Check size={11} /> {count} ADDED
                  </>
                ) : (
                  c.tag
                )}
              </span>
            </div>
            <h3>
              {boot?.runtime === "android" && c.id === "cli"
                ? "Phone files & built-in tools"
                : c.label}
              <ArrowUpRight size={17} />
            </h3>
            <p>
              {boot?.runtime === "android" && c.id === "cli"
                ? "Open a phone folder, import mixed assets, and run the built-in Android shell. Termux is optional, not required."
                : boot?.runtime === "android" && c.id === "local"
                  ? "Connect an already-running loopback model endpoint. An offline model engine is not bundled with this app."
                  : c.description}
            </p>
            <div className="card-bottom">
              <div className="stacked-logos">
                {c.providers.map((p) => (
                  <ProviderLogo key={p} provider={p} small />
                ))}
              </div>
              <span>
                {c.id === "api"
                  ? "3 providers"
                  : c.id === "cli"
                    ? "2 coding agents"
                    : c.id === "mcp"
                      ? "MCP or manual"
                      : "Ollama"}
              </span>
              <span className="card-add">
                {count ? <Settings2 size={14} /> : <Plus size={16} />}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
  const renderTree = (nodes, level = 0) =>
    nodes.map((node) => (
      <TreeNode
        key={node.path}
        node={node}
        level={level}
        active={file?.path}
        onSelect={openFile}
        filter={filter}
      />
    ));
  if (!boot)
    return (
      <div className="loading-screen">
        <Mark />
        <h2>Opening your workspace</h2>
        <p>{startupError || "Connecting to your local Forge server…"}</p>
        {startupError && (
          <>
            <button className="button primary" onClick={start}>
              Try again
            </button>
            <label className="field-label">Server access token</label>
            <input
              className="input"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Only if your server requires one"
            />
            <button
              className="button secondary"
              onClick={() => {
                sessionStorage.setItem("forge-token", token);
                start();
              }}
            >
              Unlock server
            </button>
          </>
        )}
      </div>
    );
  return (
    <div
      className={`app-shell ${boot?.runtime === "android" ? "android-shell" : ""}`}
    >
      <header className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setPage("setup");
          }}
        >
          <Mark small />
          <span>
            forge<span className="brand-dot">.</span>
          </span>
          <span className="beta-tag">BETA</span>
        </a>
        <div className="topbar-center">
          <Monitor size={13} />
          <span>
            {instance.mode === "remote"
              ? "Remote workspace"
              : boot?.runtime === "android"
                ? "On-device workspace"
                : "Personal workspace"}
          </span>
          <ChevronRight size={12} />
          <strong>{boot.name}</strong>
          <span className="local-badge">
            <span />{" "}
            {instance.mode === "remote"
              ? "REMOTE"
              : boot?.runtime === "android"
                ? "DEVICE"
                : "LOCAL"}
          </span>
        </div>
        <div className="topbar-actions">
          <button
            className="topbar-search"
            onClick={() => setModal("palette")}
            title="Search files and actions (Ctrl/⌘ K)"
          >
            <Search size={14} />
            <span>Find your next move…</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="topbar-help"
            onClick={() => setPage("platforms")}
            title="Platforms and devices"
          >
            <Monitor size={14} />
            <span>Apps & devices</span>
          </button>
          <button className="topbar-help" onClick={() => setModal("guide")}>
            <BookOpen size={14} />
            <span>Quick guide</span>
            <ArrowUpRight size={12} />
          </button>
          <div className="avatar">Y</div>
        </div>
      </header>
      <div className="app-body">
        <aside className={`sidebar ${sidebar ? "" : "collapsed"}`}>
          <div className="workspace-switch">
            <div className="workspace-avatar">
              <Layers3 size={17} />
            </div>
            <div>
              <strong>My workspace</strong>
              <span>Personal · Local-first</span>
            </div>
            <button
              className="icon-button"
              aria-label="Open workspace settings"
              onClick={() =>
                setModal(boot?.runtime === "android" ? "device" : "folder")
              }
            >
              <ChevronDown size={15} />
            </button>
          </div>
          <div className="sidebar-section-label">WORKSPACE</div>
          <nav>
            <button
              className={`nav-item ${page === "setup" ? "active" : ""}`}
              onClick={() => setPage("setup")}
            >
              <Sparkles size={17} />
              <span>Get started</span>
              <span className="new-dot" />
            </button>
            <button
              className={`nav-item ${page === "editor" ? "active" : ""}`}
              onClick={enterEditor}
            >
              <Files size={17} />
              <span>Explorer</span>
              <span className="keyboard-hint">⌘ E</span>
            </button>
            <button
              className={`nav-item ${page === "connections" ? "active" : ""}`}
              onClick={() => setPage("connections")}
            >
              <Plug size={17} />
              <span>Connections</span>
              {connections.length > 0 && (
                <span className="nav-count">{connections.length}</span>
              )}
            </button>
            <button
              className={`nav-item ${page === "activity" ? "active" : ""}`}
              onClick={() => setPage("activity")}
            >
              <History size={17} />
              <span>Activity</span>
              {running && <Loader2 size={13} className="spin" />}
            </button>
          </nav>
          <button
            className={`nav-item ${page === "platforms" ? "active" : ""}`}
            onClick={() => setPage("platforms")}
          >
            <Monitor size={17} />
            <span>Apps & devices</span>
          </button>
          <div className="sidebar-divider" />
          <div className="sidebar-section-label project-label">
            PROJECT{" "}
            <button
              className="icon-button"
              title="Open folder"
              onClick={() =>
                setModal(boot?.runtime === "android" ? "device" : "folder")
              }
            >
              <Plus size={14} />
            </button>
          </div>
          <button className="project-item" onClick={enterEditor}>
            <FolderOpen size={16} />
            <span>{boot.name}</span>
            <ChevronRight size={13} />
          </button>
          <div className="sidebar-bottom">
            <div className="privacy-card">
              <div>
                <ShieldCheck size={18} />
                <span>Built around your privacy</span>
              </div>
              <p>
                Your files stay on the machine running Forge. Your keys stay
                yours.
              </p>
              <button onClick={() => setModal("privacy")}>
                How it works <ArrowUpRight size={12} />
              </button>
            </div>
            <button className="nav-item" onClick={() => setModal("settings")}>
              <Settings2 size={17} />
              <span>Workspace settings</span>
            </button>
            <button className="nav-item" onClick={() => setModal("guide")}>
              <HelpCircle size={17} />
              <span>Help & documentation</span>
              <ArrowUpRight size={13} />
            </button>
            <div className="sidebar-version">
              <span>
                <span className="green-dot" /> Local engine online
              </span>
              <span>v0.2.0</span>
            </div>
          </div>
        </aside>
        <main className={`main-area ${page === "editor" ? "editor-main" : ""}`}>
          {page === "setup" && (
            <>
              <div className="page-toolbar">
                <div>
                  <button
                    className="icon-button subtle"
                    aria-label="Toggle sidebar"
                    onClick={() => setSidebar(!sidebar)}
                  >
                    <PanelLeftClose size={16} />
                  </button>
                  <span className="toolbar-slash">/</span>
                  <span>Get started</span>
                </div>
                <span className="toolbar-note">
                  <LockKeyhole size={12} /> A workspace that works your way
                </span>
              </div>
              <div className="setup-layout">
                <section className="setup-content">
                  <div className="welcome-eyebrow">
                    <span className="little-spark">✳</span> LESS SETUP. MORE
                    MAKING.
                  </div>
                  <h1>
                    Great ideas need
                    <br />a <span>great workspace.</span>
                  </h1>
                  <p className="welcome-description">
                    Meet your local-first coding workspace. Bring your favorite
                    AI,
                    <br className="desktop-br" /> connect an agent, or keep
                    everything on your machine.
                  </p>
                  <div className="section-heading">
                    <div>
                      <h2>How would you like to build?</h2>
                      <p>Start with one. Add more whenever you like.</p>
                    </div>
                    <span className="multiple-badge">
                      <Layers3 size={12} /> Mix & match
                    </span>
                  </div>
                  {connectionCards}
                  <div className="explore-banner">
                    <div className="explore-icon">
                      <Code2 size={22} />
                    </div>
                    <div>
                      <strong>Just looking around?</strong>
                      <p>
                        No connection needed to explore and edit your files.
                      </p>
                    </div>
                    <button
                      className="button secondary small"
                      onClick={enterEditor}
                    >
                      Explore workspace <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="trust-line">
                    <span>
                      <ShieldCheck size={13} /> Local-first by design
                    </span>
                    <i />
                    <span>
                      <Unplug size={13} /> No provider lock-in
                    </span>
                    <i />
                    <span>
                      <Code2 size={13} /> Made for makers
                    </span>
                  </div>
                </section>
                <aside className="setup-guide">
                  <div className="guide-heading">
                    <span className="guide-star">
                      <Sparkles size={17} />
                    </span>
                    <span>A LITTLE GUIDANCE</span>
                  </div>
                  <h3>
                    Make yourself
                    <br />
                    at home.
                  </h3>
                  <p className="guide-intro">
                    Your next project starts with a workspace that feels like
                    yours.
                  </p>
                  <div className="setup-steps">
                    <div className="setup-step active">
                      <span className="step-number">
                        {connections.length ? <Check size={13} /> : "1"}
                      </span>
                      <div>
                        <h4>Choose your intelligence</h4>
                        <p>
                          Connect an API, an agent, or a local model. It’s your
                          call.
                        </p>
                        {connections.length ? (
                          <span className="step-chip success">
                            {connections.length} connection
                            {connections.length > 1 ? "s" : ""} added
                          </span>
                        ) : (
                          <span className="step-chip">YOU ARE HERE</span>
                        )}
                      </div>
                    </div>
                    <div className="setup-step">
                      <span className="step-number">2</span>
                      <div>
                        <h4>Bring your project</h4>
                        <p>
                          Open a local folder, or make something from scratch.
                        </p>
                      </div>
                    </div>
                    <div className="setup-step">
                      <span className="step-number">3</span>
                      <div>
                        <h4>Find your flow</h4>
                        <p>
                          Write, ask, review, and build.
                          <br />
                          All in one place.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="good-to-know">
                    <span>
                      <span>✦</span> GOOD TO KNOW
                    </span>
                    <p>
                      You don’t have to pick just one. Use a local model for
                      private work and an API for the heavy lifting.
                    </p>
                  </div>
                  <button
                    className="guide-link"
                    onClick={() => setModal("guide")}
                  >
                    Need a hand getting started? <ArrowUpRight size={13} />
                  </button>
                  <div className="guide-art" aria-hidden="true">
                    <div className="art-orbit one" />
                    <div className="art-orbit two" />
                    <div className="art-cube">
                      <Mark />
                    </div>
                    <span className="art-spark a">✦</span>
                    <span className="art-spark b">✳</span>
                    <span className="art-dot" />
                  </div>
                </aside>
              </div>
              <footer className="setup-footer">
                <span>
                  <span
                    className={connections.length ? "green-dot" : "empty-dot"}
                  />
                  {connections.length
                    ? `${connections.length} connection${connections.length > 1 ? "s" : ""} ready to configure your flow`
                    : "Your workspace, your choice. No connection required."}
                </span>
                <button className="button primary" onClick={enterEditor}>
                  Open workspace <ArrowRight size={16} />
                </button>
              </footer>
            </>
          )}
          {page === "connectors" && (
            <ConnectorCenter
              notify={notify}
              onModels={() => setPage("connections")}
            />
          )}
          {page === "platforms" && (
            <PlatformCenter
              boot={boot}
              instance={instance}
              notify={notify}
              onRemote={() => {
                if (running || dirty) {
                  notify(
                    "Stop tasks and save your editor before switching hosts.",
                  );
                  return;
                }
                setModal("remote");
              }}
              onDevice={() => setModal("device")}
            />
          )}
          {page === "connections" && (
            <>
              <div className="page-toolbar">
                <div>
                  <Plug size={16} />
                  <span className="toolbar-slash">/</span>
                  <span>Connections</span>
                </div>
                <span className="toolbar-note">
                  One workspace. Many possibilities.
                </span>
              </div>
              <section className="standard-page">
                <div className="page-eyebrow">YOUR INTELLIGENCE LAYER</div>
                <h1>Better together.</h1>
                <p className="page-description">
                  Connect the tools you love. Choose a connection for each task.
                </p>
                {connections.length > 0 && (
                  <div className="saved-connections">
                    <h2>
                      Your connections <span>{connections.length}</span>
                    </h2>
                    {connections.map((c) => (
                      <div key={c.id} className="saved-connection">
                        <ProviderLogo provider={c.provider} />
                        <div>
                          <strong>{c.name}</strong>
                          <span>
                            {c.needsKey
                              ? "API key needed after restart"
                              : c.model ||
                                (c.kind === "mcp"
                                  ? "Setup guide · connect in Claude Desktop"
                                  : c.kind === "manual"
                                    ? "Copy-and-paste workflow"
                                    : "Installed CLI · account required")}
                          </span>
                        </div>
                        <span className="connection-status">
                          {c.needsKey
                            ? "Needs key"
                            : c.verifiedAt && !c.needsKey
                              ? "Verified by a completed task"
                              : ["api", "local"].includes(c.kind)
                                ? "Configured · verify on first task"
                                : c.kind === "mcp"
                                  ? "External setup"
                                  : "Available"}
                        </span>
                        <button
                          className={`button small ${active === c.id ? "soft" : "secondary"}`}
                          onClick={() => {
                            setActive(c.id);
                            notify(`${c.name} selected for your next task`);
                          }}
                        >
                          {active === c.id ? (
                            <>
                              <Check size={13} />
                              Selected
                            </>
                          ) : (
                            "Select"
                          )}
                        </button>
                        <button
                          className="icon-button danger-hover"
                          aria-label={`Remove ${c.name}`}
                          disabled={running}
                          onClick={async () => {
                            try {
                              const data = await api(`/connections/${c.id}`, {
                                method: "DELETE",
                                body: {},
                              });
                              setConnections(data.connections);
                              if (active === c.id)
                                setActive(data.connections[0]?.id || "");
                              notify(`${c.name} removed`);
                            } catch (e) {
                              notify(e.message);
                            }
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="section-heading">
                  <div>
                    <h2>
                      {connections.length
                        ? "Add another connection"
                        : "Find your starting point"}
                    </h2>
                    <p>All connection types include a step-by-step guide.</p>
                  </div>
                </div>
                {connectionCards}
                <div className="notice">
                  <LockKeyhole size={17} />
                  <p>
                    Connections and task history are saved on this runtime. Keys
                    stay session-only unless you explicitly opt into encrypted
                    storage. No automatic failover: your prompt only goes to the
                    connection you select.
                  </p>
                </div>
              </section>
            </>
          )}
          {page === "activity" && (
            <>
              <div className="page-toolbar">
                <div>
                  <History size={16} />
                  <span className="toolbar-slash">/</span>
                  <span>Activity</span>
                </div>
                <button
                  className="button small secondary"
                  onClick={() => setActivities([])}
                >
                  Clear log
                </button>
              </div>
              <section className="standard-page">
                <div className="page-eyebrow">A LITTLE VISIBILITY</div>
                <h1>Behind the build.</h1>
                <p className="page-description">
                  Workspace activity from this browser session. No secrets
                  logged.
                </p>
                <div className="task-history">
                  <div className="section-heading">
                    <div>
                      <h2>Saved tasks</h2>
                      <p>
                        Recover output and pending proposals after reloading.
                      </p>
                    </div>
                    <button
                      className="button small secondary"
                      onClick={async () => {
                        try {
                          setTaskHistory(await api("/jobs"));
                        } catch (e) {
                          notify(e.message);
                        }
                      }}
                    >
                      <RefreshCw size={13} />
                      Refresh
                    </button>
                  </div>
                  {taskHistory.length ? (
                    taskHistory.map((t) => (
                      <button
                        className="task-history-item"
                        key={t.id}
                        onClick={() => {
                          if (running && job?.id !== t.id) {
                            notify(
                              "Stop the current task before opening another saved task.",
                            );
                            return;
                          }
                          setMessages([
                            { role: "user", content: t.prompt },
                            ...(t.status === "running"
                              ? []
                              : [
                                  {
                                    role: "assistant",
                                    content: t.output,
                                    error: t.error,
                                    job: t,
                                  },
                                ]),
                          ]);
                          setJob(t);
                          setPage("editor");
                        }}
                      >
                        <span className={`task-status ${t.status}`}>
                          {t.status}
                        </span>
                        <strong>{t.prompt}</strong>
                        <time>
                          {t.created
                            ? new Date(t.created).toLocaleString()
                            : "Previous session"}
                        </time>
                        <ChevronRight size={14} />
                      </button>
                    ))
                  ) : (
                    <p className="fine-print">
                      No saved tasks yet. Your next task will appear here.
                    </p>
                  )}
                </div>
                <div className="activity-list">
                  {activities.length ? (
                    activities.map((a, i) => (
                      <div key={i}>
                        <span className="activity-dot" />
                        <time>{a.time}</time>
                        <span>{a.message}</span>
                        <Check size={14} />
                      </div>
                    ))
                  ) : (
                    <div className="empty-state">
                      <History size={28} />
                      <h3>A clean slate</h3>
                      <p>Your workspace activity will appear here.</p>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}
          {page === "editor" && (
            <div className={`ide-layout mobile-${mobilePane}`}>
              <div className="file-explorer">
                <div className="explorer-title">
                  <span>EXPLORER</span>
                  <div>
                    <button
                      className="icon-button"
                      title="Refresh files"
                      onClick={loadFiles}
                    >
                      <RefreshCw size={13} />
                    </button>
                    <button
                      className="icon-button"
                      title="New file"
                      onClick={() => setModal("newFile")}
                      disabled={running}
                    >
                      <FilePlus2 size={14} />
                    </button>
                    <button
                      className="icon-button"
                      title="Open folder"
                      onClick={() =>
                        setModal(
                          boot?.runtime === "android" ? "device" : "folder",
                        )
                      }
                      disabled={running}
                    >
                      <FolderOpen size={14} />
                    </button>
                  </div>
                </div>
                <div className="file-search">
                  <Search size={13} />
                  <input
                    aria-label="Filter files"
                    placeholder="Find a file…"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                  {filter && (
                    <button
                      className="icon-button"
                      aria-label="Clear filter"
                      onClick={() => setFilter("")}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                <div className="tree-root">
                  <ChevronDown size={13} />
                  <FolderOpen size={14} />
                  <span>{boot.name}</span>
                </div>
                <div className="file-tree">
                  {renderTree(files)}
                  {!files.length && (
                    <div className="tree-empty">
                      No files yet.
                      <button onClick={() => setModal("newFile")}>
                        Create your first file
                      </button>
                    </div>
                  )}
                </div>
                <div className="explorer-bottom">
                  <HardDrive size={13} />
                  <span title={boot.workspace}>{boot.workspace}</span>
                </div>
              </div>
              <section className="editor-center">
                <div className="editor-tabs">
                  {tabs.map((t) => (
                    <div
                      key={t.path}
                      className={`editor-tab ${file?.path === t.path ? "active" : ""}`}
                    >
                      <button onClick={() => openFile(t)}>
                        <FileCode2 size={13} />
                        {t.name}
                        {file?.path === t.path && dirty && (
                          <span className="dirty-dot" />
                        )}
                      </button>
                      <button
                        aria-label={`Close ${t.name}`}
                        onClick={() => {
                          if (
                            file?.path === t.path &&
                            dirty &&
                            !window.confirm("Discard unsaved changes?")
                          )
                            return;
                          const remaining = tabs.filter(
                            (tab) => tab.path !== t.path,
                          );
                          setTabs(remaining);
                          if (file?.path === t.path) {
                            setFile(null);
                            setText("");
                            setOriginal("");
                          }
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                  {!tabs.length && (
                    <span className="empty-tab">Your canvas awaits</span>
                  )}
                </div>
                {file ? (
                  <>
                    <div className="editor-breadcrumb">
                      <span>{boot.name}</span>
                      <ChevronRight size={12} />
                      <FileCode2 size={13} />
                      <span>{file.path}</span>
                      <div className="editor-file-actions">
                        <button
                          className="text-button"
                          title="File checkpoints"
                          disabled={running}
                          onClick={() => setModal("checkpoints")}
                        >
                          <History size={13} />
                        </button>
                        <button
                          className="text-button"
                          title="Reload file from disk"
                          onClick={() => openFile(file)}
                        >
                          <RefreshCw size={12} />
                        </button>
                        <button
                          className="button small secondary"
                          onClick={save}
                          disabled={!dirty || saving || running}
                        >
                          {saving ? (
                            <Loader2 className="spin" size={12} />
                          ) : (
                            <Check size={12} />
                          )}{" "}
                          {dirty ? "Save changes" : "Saved"}
                        </button>
                      </div>
                    </div>
                    {file.binary ? (
                      <div className="editor-empty">
                        <FileCode2 size={36} />
                        <h2>Asset preserved, not converted.</h2>
                        <p>
                          <strong>{file.path}</strong> ·{" "}
                          {Number(file.size || 0).toLocaleString()} bytes
                        </p>
                        <p>
                          {file.notice ||
                            "This file is not editable UTF-8 text."}
                        </p>
                        <p>
                          Original bytes stay in the project and are included in
                          ZIP export and phone-folder sync. Images, PDFs, office
                          files and archives are assets—not text editors or
                          built-in document viewers.
                        </p>
                        <button
                          className="button secondary"
                          onClick={() => setModal("device")}
                        >
                          <HardDrive size={15} />
                          Device tools / export
                        </button>
                      </div>
                    ) : (
                      <div className="code-editor">
                        <div
                          className="line-numbers"
                          aria-hidden="true"
                          id="line-numbers"
                        >
                          {text.split("\n").map((_, i) => (
                            <div key={i}>{i + 1}</div>
                          ))}
                        </div>
                        <textarea
                          aria-label={`Edit ${file.path}`}
                          spellCheck="false"
                          value={text}
                          disabled={loadingFile || running}
                          onChange={(e) => setText(e.target.value)}
                          onScroll={(e) => {
                            document.getElementById("line-numbers").scrollTop =
                              e.currentTarget.scrollTop;
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Tab") {
                              e.preventDefault();
                              const el = e.currentTarget;
                              const start = el.selectionStart;
                              const end = el.selectionEnd;
                              setText(
                                (prev) =>
                                  prev.slice(0, start) + "  " + prev.slice(end),
                              );
                              requestAnimationFrame(() => {
                                el.selectionStart = el.selectionEnd = start + 2;
                              });
                            }
                          }}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="editor-empty">
                    <div className="editor-watermark">
                      <Mark />
                    </div>
                    <h2>A space to make things.</h2>
                    <p>
                      Open a file from the explorer, or start something new.
                    </p>
                    <button
                      className="button secondary"
                      onClick={() => setModal("newFile")}
                    >
                      <Plus size={15} /> New file
                    </button>
                    <div className="shortcut-list">
                      <span>
                        Save file <kbd>⌘ / Ctrl S</kbd>
                      </span>
                      <span>
                        Connections <kbd>⌘ / Ctrl ,</kbd>
                      </span>
                    </div>
                  </div>
                )}
                <div className="workspace-tools-bar">
                  <button
                    disabled={running || dirty}
                    onClick={() => setModal("command")}
                  >
                    <Terminal size={12} />
                    Run command
                  </button>
                  <button
                    disabled={running}
                    onClick={() => setModal("checkpoints")}
                  >
                    <History size={12} />
                    Checkpoints
                  </button>
                  {boot?.runtime === "android" ? (
                    <button
                      disabled={running || dirty}
                      onClick={() => setModal("device")}
                    >
                      <HardDrive size={12} />
                      Device tools
                    </button>
                  ) : (
                    <button
                      onClick={async () => {
                        try {
                          setGit(await api("/git"));
                          setModal("git");
                        } catch (e) {
                          notify(e.message);
                        }
                      }}
                    >
                      <GitBranch size={12} />
                      Git status
                    </button>
                  )}
                </div>
                <div className="output-bar">
                  <button onClick={() => setShowOutput(!showOutput)}>
                    <Terminal size={13} /> TASK OUTPUT{" "}
                    {running && <span className="green-dot" />}
                    {showOutput ? (
                      <ChevronDown size={13} />
                    ) : (
                      <ChevronUp size={13} />
                    )}
                  </button>
                  <span>
                    {file
                      ? file.binary
                        ? `${Number(file.size || 0).toLocaleString()} bytes · preserved asset`
                        : `${text.split("\n").length} lines · UTF-8`
                      : "Ready when you are"}
                  </span>
                </div>
                {showOutput && (
                  <pre className="output-panel">
                    {job?.output ||
                      job?.error ||
                      "No task output yet.\nConnect an agent and send a task to get started.\nUse Run command for explicitly approved execution where enabled."}
                  </pre>
                )}
              </section>
              <aside className="agent-panel">
                <div className="agent-header">
                  <div>
                    <Sparkles size={16} />
                    <strong>Build with a little help</strong>
                  </div>
                  <button
                    className="icon-button"
                    title="New conversation"
                    disabled={running}
                    onClick={() => {
                      if (
                        messages.some((m) =>
                          m.job?.proposals.some((p) => p.status === "pending"),
                        ) &&
                        !window.confirm(
                          "Start a new conversation? Saved tasks and their pending proposals remain available in Activity.",
                        )
                      )
                        return;
                      setMessages([]);
                      setJob(null);
                    }}
                  >
                    <Plus size={17} />
                  </button>
                </div>
                <div className="agent-messages">
                  {!messages.length && !running && (
                    <div className="agent-welcome">
                      <div className="agent-spark">
                        <Sparkles size={25} strokeWidth={1.4} />
                      </div>
                      <h3>What are we making?</h3>
                      <p>
                        A small fix, a fresh idea, or your next big thing. Start
                        with a task.
                      </p>
                      <div className="suggestions">
                        {[
                          "Explain this project’s structure",
                          "Review the code and suggest improvements",
                          "Create a simple personal portfolio",
                        ].map((s) => (
                          <button key={s} onClick={() => setPrompt(s)}>
                            {s}
                            <ArrowUpRight size={13} />
                          </button>
                        ))}
                      </div>
                      <div className="agent-safety">
                        <ShieldCheck size={14} />
                        <span>
                          API file changes are proposed first.
                          <br />
                          You review before anything is saved.
                        </span>
                      </div>
                    </div>
                  )}
                  {messages.map((m, i) => (
                    <div key={i} className={`chat-message ${m.role}`}>
                      <div className="message-author">
                        {m.role === "user" ? (
                          <span className="mini-avatar">Y</span>
                        ) : (
                          <span className="mini-forge">
                            <Sparkles size={12} />
                          </span>
                        )}
                        <strong>
                          {m.role === "user"
                            ? "You"
                            : definitions[m.job?.provider]?.name || "Forge"}
                        </strong>
                        {m.role === "assistant" && <span>· assistant</span>}
                      </div>
                      {m.content && (
                        <div className="message-content">{m.content}</div>
                      )}
                      {m.error && (
                        <div className="error-box">
                          <AlertCircle size={14} />
                          {m.error}
                        </div>
                      )}
                      {m.job?.proposals.map((p) => (
                        <div className="proposal-card" key={p.id}>
                          <div>
                            <FileCode2 size={14} />
                            <strong>{p.path}</strong>
                          </div>
                          <span>
                            {p.before === null ? "New file" : "File update"} ·{" "}
                            {p.content.split("\n").length} lines
                          </span>
                          {p.status === "pending" ? (
                            <button
                              className="button small soft"
                              onClick={() =>
                                setPreviewProposal({ ...p, jobId: m.job.id })
                              }
                            >
                              <Eye size={13} />
                              Review change
                              <ArrowRight size={12} />
                            </button>
                          ) : (
                            <span className={`proposal-status ${p.status}`}>
                              {p.status === "approved" ? (
                                <CheckCheck size={13} />
                              ) : (
                                <X size={13} />
                              )}{" "}
                              {p.status === "approved"
                                ? "Applied to workspace"
                                : "Rejected"}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                  {running && (
                    <div className="chat-message assistant">
                      <div className="message-author">
                        <Loader2 size={13} className="spin" />
                        <strong>Working on it</strong>
                      </div>
                      <div className="message-content">{job.output}</div>
                      <div className="activity-indicator">{job.activity}</div>
                    </div>
                  )}
                  <TeamTimeline job={job} />
                  <div ref={messagesEnd} />
                </div>
                <div className="agent-compose">
                  <ChatAttachments
                    selected={attachments}
                    onChange={setAttachments}
                    disabled={running}
                    notify={notify}
                  />

                  <TeamControls
                    enabled={teamEnabled}
                    onChange={setTeamEnabled}
                    connections={connections}
                    lead={selected}
                    members={teamMembers}
                    onMembers={setTeamMembers}
                    disabled={running}
                  />
                  <div className="compose-box">
                    <textarea
                      aria-label="Task for your agent"
                      placeholder={
                        selected?.kind === "mcp"
                          ? "Describe a task to hand off to Claude…"
                          : "Describe what you’d like to build…"
                      }
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          submitTask();
                        }
                      }}
                      disabled={running}
                    />
                    <div className="compose-actions">
                      <span>
                        <ShieldCheck size={12} />
                        {selected?.kind === "cli"
                          ? "External agent"
                          : "Review changes"}
                      </span>
                      {running ? (
                        <button
                          className="send-button stop"
                          title="Stop task"
                          onClick={async () => {
                            try {
                              await api(`/jobs/${job.id}/cancel`, {
                                method: "POST",
                                body: {},
                              });
                            } catch (e) {
                              notify(e.message);
                            }
                          }}
                        >
                          <Square size={13} fill="currentColor" />
                        </button>
                      ) : (
                        <button
                          className="send-button"
                          disabled={!prompt.trim() || working}
                          title="Send task"
                          onClick={() => submitTask()}
                        >
                          {working ? (
                            <Loader2 size={15} className="spin" />
                          ) : (
                            <ArrowUp size={17} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="model-picker">
                    <span className="model-dot" />
                    <select
                      aria-label="Active connection"
                      value={active}
                      onChange={(e) => setActive(e.target.value)}
                      disabled={running}
                    >
                      <option value="" disabled>
                        Choose a connection
                      </option>
                      {connections.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.model ? ` · ${c.model}` : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      className="icon-button"
                      title="Manage connections"
                      onClick={() => setPage("connections")}
                    >
                      <Settings2 size={13} />
                    </button>
                  </div>
                  <p className="compose-disclaimer">
                    AI can make mistakes. Always review its work.
                  </p>
                </div>
              </aside>
              <nav
                className="mobile-workspace-tabs"
                aria-label="Workspace panels"
              >
                <button
                  className={mobilePane === "files" ? "active" : ""}
                  onClick={() => setMobilePane("files")}
                >
                  <Files size={16} />
                  Files
                </button>
                <button
                  className={mobilePane === "code" ? "active" : ""}
                  onClick={() => setMobilePane("code")}
                >
                  <Code2 size={17} />
                  Editor{dirty && <span className="dirty-dot" />}
                </button>
                <button
                  className={mobilePane === "agent" ? "active" : ""}
                  onClick={() => setMobilePane("agent")}
                >
                  <Sparkles size={16} />
                  Agent{running && <span className="green-dot" />}
                </button>
              </nav>
            </div>
          )}
        </main>
      </div>
      {boot?.runtime === "android" && (
        <nav className="android-navigation" aria-label="Main navigation">
          <button
            className={
              page === "editor" && mobilePane === "agent" ? "active" : ""
            }
            onClick={() => {
              setPage("editor");
              setMobilePane("agent");
            }}
          >
            <MessageCircle size={20} />
            Chat
          </button>
          <button
            className={
              page === "editor" && mobilePane !== "agent" ? "active" : ""
            }
            onClick={() => {
              setPage("editor");
              setMobilePane("files");
            }}
          >
            <Files size={20} />
            Workspace
          </button>
          <button
            className={page === "activity" ? "active" : ""}
            onClick={() => setPage("activity")}
          >
            <History size={20} />
            Activity
          </button>
          <button
            className={page === "connectors" ? "active" : ""}
            onClick={() => setPage("connectors")}
          >
            <Plug size={20} />
            Connectors
          </button>
        </nav>
      )}
      <footer className="statusbar">
        <div>
          <span>
            <span className="green-dot" /> Engine connected
          </span>
          <span className="status-divider" />
          <button
            onClick={() =>
              setModal(boot?.runtime === "android" ? "device" : "folder")
            }
          >
            <Folder size={11} />
            {boot.name}
          </button>
        </div>
        <div>
          <button onClick={() => setPage("connections")}>
            <Plug size={11} />
            {connections.length} connection{connections.length !== 1 ? "s" : ""}
          </button>
          <span className="status-divider" />
          <span>
            <ShieldCheck size={11} /> Local-first. Always.
          </span>
          <button title="Help" onClick={() => setModal("guide")}>
            <HelpCircle size={12} />
          </button>
        </div>
      </footer>
      {modal === "palette" && (
        <PaletteDialog
          Modal={Modal}
          files={files}
          onFile={openFile}
          onAction={(key) => {
            if (
              (key === "remote" ||
                key === "folder" ||
                key === "command" ||
                key === "device") &&
              (running || dirty)
            ) {
              notify("Stop your task and save editor changes first.");
              return;
            }
            setModal(key);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "command" && (
        <CommandDialog
          Modal={Modal}
          boot={boot}
          onClose={() => setModal(null)}
          onStarted={(data) => {
            setJob(data);
            setMessages((prev) => [
              ...prev,
              { role: "user", content: `$ ${data.prompt}` },
            ]);
            setPage("editor");
            setShowOutput(true);
            setMobilePane("agent");
            log("Started explicitly approved command");
          }}
        />
      )}
      {modal === "remote" && (
        <RemoteDialog
          Modal={Modal}
          instance={instance}
          onClose={() => setModal(null)}
          onChanged={async () => {
            setFile(null);
            setTabs([]);
            setText("");
            setOriginal("");
            setMessages([]);
            setConnections([]);
            setActivities([]);
            setJob(null);
            setPage("editor");
            await start();
          }}
        />
      )}
      {modal === "device" && (
        <DeviceDialog
          dirty={dirty}
          Modal={Modal}
          onClose={() => setModal(null)}
          notify={notify}
        />
      )}
      {modal === "checkpoints" && (
        <CheckpointsDialog
          Modal={Modal}
          file={file}
          dirty={dirty}
          onClose={() => setModal(null)}
          notify={notify}
          onRestored={(result) => {
            if (file?.path === result.path) {
              setText(result.content);
              setOriginal(result.content);
            }
            loadFiles();
            log(`Restored ${result.path}`);
          }}
        />
      )}
      {modal === "git" && (
        <Modal
          title="Your working tree"
          subtitle="Read-only Git status. No commit or push is performed."
          onClose={() => setModal(null)}
        >
          <div className="modal-body">
            {git?.available ? (
              <>
                <div className="git-branch">
                  <GitBranch size={17} />
                  {git.branch}
                </div>
                <pre className="code-block">
                  {git.status || "Working tree is clean."}
                </pre>
              </>
            ) : (
              <div className="notice">
                <GitBranch size={17} />
                <p>{git?.reason}</p>
              </div>
            )}
          </div>
        </Modal>
      )}
      {category && (
        <ConnectionModal
          category={category}
          boot={boot}
          onClose={() => setCategory(null)}
          onAdd={addConnections}
          notify={notify}
        />
      )}
      {modal === "folder" && (
        <Modal
          title="Bring your project"
          subtitle="Open an existing folder on the machine running Forge."
          onClose={() => setModal(null)}
        >
          <form onSubmit={openWorkspace}>
            <div className="modal-body">
              <label className="field-label" htmlFor="folder-path">
                Absolute folder path
              </label>
              {window.forgeDesktop && instance.mode !== "remote" && (
                <button
                  type="button"
                  className="button secondary native-folder-button"
                  onClick={async () => {
                    try {
                      const picked = await window.forgeDesktop.chooseFolder();
                      if (picked) setFolderPath(picked);
                    } catch (e) {
                      notify(e.message);
                    }
                  }}
                >
                  <FolderOpen size={15} />
                  Choose folder…
                </button>
              )}
              <div className="input-icon">
                <FolderOpen size={16} />
                <input
                  id="folder-path"
                  value={folderPath}
                  onChange={(e) => setFolderPath(e.target.value)}
                  placeholder="/Users/you/projects/my-project"
                  required
                />
              </div>
              <div className="notice">
                <Monitor size={17} />
                <p>
                  In a hosted preview, this selects a folder on the preview
                  server, not on your computer. Run Forge locally to edit your
                  own files. Allowed parent: <code>{boot.allowedRoot}</code>.
                </p>
              </div>
            </div>
            <footer className="modal-footer">
              <button
                type="button"
                className="button secondary"
                onClick={() => setModal(null)}
              >
                Cancel
              </button>
              <button className="button primary" disabled={working || running}>
                {working ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <FolderOpen size={15} />
                )}{" "}
                Open folder
              </button>
            </footer>
          </form>
        </Modal>
      )}
      {modal === "newFile" && (
        <Modal
          title="A new beginning"
          subtitle="Create a file in your current workspace."
          onClose={() => setModal(null)}
        >
          <form onSubmit={createFile}>
            <div className="modal-body">
              <label className="field-label" htmlFor="new-file">
                File path
              </label>
              <input
                id="new-file"
                className="input mono"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
                placeholder="src/hello.js"
                required
              />
              <p className="fine-print">
                Folders are created automatically. Existing files won’t be
                overwritten.
              </p>
            </div>
            <footer className="modal-footer">
              <span>{boot.name}</span>
              <button className="button primary" disabled={working || running}>
                <FilePlus2 size={15} /> Create file
              </button>
            </footer>
          </form>
        </Modal>
      )}
      {modal === "external" && (
        <Modal
          title="Launch your installed agent?"
          subtitle={selected?.name}
          onClose={() => setModal(null)}
        >
          <div className="modal-body">
            <div className="notice warning">
              <AlertCircle size={20} />
              <p>
                {selected?.provider === "claude"
                  ? "Claude Code will run in read-only planning mode. It can inspect files, but this connection does not apply file changes."
                  : "Antigravity runs as your OS user under its own configured permissions. It may edit files or execute commands without Forge’s proposal review. Only continue if you trust its settings."}
              </p>
            </div>
            <p className="fine-print">
              The task will be sent through the official CLI using its existing
              authentication. Account limits apply. No API key is copied into
              Forge. Task limit: five minutes.
            </p>
          </div>
          <footer className="modal-footer">
            <button className="button secondary" onClick={() => setModal(null)}>
              Cancel
            </button>
            <button
              className="button primary"
              disabled={working}
              onClick={() => submitTask(true)}
            >
              Launch agent <ArrowUpRight size={14} />
            </button>
          </footer>
        </Modal>
      )}
      {modal === "handoff" && (
        <Modal
          title={
            selected?.kind === "mcp"
              ? "Continue in Claude"
              : "Your handoff, ready to go"
          }
          subtitle="Your selected connection does not receive prompts inside Forge."
          onClose={() => setModal(null)}
          wide
        >
          <div className="modal-body">
            {selected?.kind === "mcp" && (
              <div className="notice">
                <Plug size={17} />
                <p>
                  After configuring Forge in Claude Desktop, ask Claude to use
                  its Forge tools. Click below to revisit the local MCP setup.
                </p>
              </div>
            )}
            <div className="code-heading">
              <span>Includes the current editor file, if open</span>
              <CopyButton text={handoff()} onError={notify} />
            </div>
            <textarea className="handoff-text" readOnly value={handoff()} />
            <p className="fine-print">
              Copy this into your chat app. Review its output, paste updated
              code into the Forge editor, and save. No background connection or
              autonomous editing is implied.
            </p>
          </div>
          <footer className="modal-footer">
            <button
              className="button secondary"
              onClick={() => {
                setModal(null);
                setCategory("mcp");
              }}
            >
              MCP setup
            </button>
            <button className="button primary" onClick={() => setModal(null)}>
              Back to workspace <ArrowRight size={14} />
            </button>
          </footer>
        </Modal>
      )}
      {previewProposal && (
        <Modal
          title={`Review: ${previewProposal.path}`}
          subtitle="Nothing is written until you approve. The original file is checked for conflicts."
          wide
          onClose={() => setPreviewProposal(null)}
        >
          <div className="proposal-review">
            <div>
              <span className="diff-label">
                BEFORE {previewProposal.before === null && "· NEW FILE"}
              </span>
              <pre>{previewProposal.before ?? "(file does not exist)"}</pre>
            </div>
            <div>
              <span className="diff-label after">PROPOSED CONTENT</span>
              <pre>{previewProposal.content}</pre>
            </div>
          </div>
          <footer className="modal-footer">
            <button
              className="button secondary"
              disabled={working}
              onClick={() =>
                review(previewProposal.jobId, previewProposal.id, "reject")
              }
            >
              <X size={14} />
              Reject
            </button>
            <button
              className="button primary"
              disabled={working || running || dirty}
              onClick={() =>
                review(previewProposal.jobId, previewProposal.id, "approve")
              }
            >
              <Check size={14} />
              {dirty ? "Save your editor changes first" : "Approve & save file"}
            </button>
          </footer>
        </Modal>
      )}
      {modal === "settings" && (
        <Modal
          title="Your workspace, your rules"
          subtitle="Local settings for this Forge session."
          onClose={() => setModal(null)}
        >
          <div className="modal-body settings-body">
            <div>
              <span>Workspace</span>
              <code>{boot.workspace}</code>
            </div>
            <div>
              <span>Server platform</span>
              <strong>{boot.platform}</strong>
            </div>
            <div>
              <span>Connection storage</span>
              <strong>
                Metadata saved · keys session-only unless encrypted
              </strong>
            </div>
            <div>
              <span>API-agent file writes</span>
              <strong>Require review</strong>
            </div>
            <div>
              <span>Runtime</span>
              <strong>
                {boot?.runtime === "android"
                  ? "Android · on-device"
                  : instance.mode === "remote"
                    ? instance.url
                    : boot?.runtime === "desktop"
                      ? "Desktop · local"
                      : "Web · server-hosted"}
              </strong>
            </div>
            <div>
              <span>Background fallback</span>
              <strong>Off · no automatic provider switching</strong>
            </div>
            <div className="notice">
              <LockKeyhole size={17} />
              <p>
                For shared or publicly accessible deployments, set
                FORGE_ACCESS_TOKEN in the server environment, then restart. A
                hosted preview is not a secure multi-user IDE.
              </p>
            </div>
            <button
              className="button secondary"
              onClick={() => {
                setModal(boot?.runtime === "android" ? "device" : "folder");
              }}
            >
              Change workspace folder <FolderOpen size={14} />
            </button>
          </div>
        </Modal>
      )}
      {(modal === "guide" || modal === "privacy") && (
        <Modal
          title={
            modal === "privacy"
              ? "Local-first. Honestly."
              : "A small guide to big ideas."
          }
          subtitle="A few things worth knowing before you get into your flow."
          onClose={() => setModal(null)}
          wide
        >
          <div className="modal-body help-content">
            <div className="help-item">
              <span>
                <FolderOpen size={19} />
              </span>
              <div>
                <h3>Start with your files</h3>
                <p>
                  In the browser or desktop app, files live on the selected
                  Forge runtime. In the native Android app, files and API-agent
                  tools live on the phone itself. Use Open folder to select an
                  existing project. For your personal computer, download this
                  repository and run <code>npm install</code>, then{" "}
                  <code>npm run dev</code>.
                </p>
              </div>
            </div>
            <div className="help-item">
              <span>
                <Plug size={19} />
              </span>
              <div>
                <h3>Choose your intelligence</h3>
                <p>
                  API connections run Forge’s tool loop with your key. Official
                  CLI adapters launch installed agents. MCP lets a compatible
                  external app control workspace tools. Manual handoff needs no
                  integration. You can add several connections and select one
                  per task.
                </p>
              </div>
            </div>
            <div className="help-item">
              <span>
                <ShieldCheck size={19} />
              </span>
              <div>
                <h3>Understand what leaves your machine</h3>
                <p>
                  With a hosted API, prompts and tool-read file contents go to
                  your selected provider. Installed agents follow their own
                  policies. Local Ollama requests go to its local endpoint.
                  Forge only stores API keys on disk when you opt into encrypted
                  storage and does not automatically send work to other
                  providers.
                </p>
              </div>
            </div>
            <div className="help-item">
              <span>
                <CheckCheck size={19} />
              </span>
              <div>
                <h3>Review before you trust</h3>
                <p>
                  API-generated changes are staged for approval. The editor
                  saves only when you click Save or press Ctrl/⌘ S. External CLI
                  and opt-in MCP writes follow their own controls and can bypass
                  Forge review. Symlinks, credential files, and Git internals
                  are excluded from Forge’s file tools.
                </p>
              </div>
            </div>
            <div className="notice warning">
              <AlertCircle size={17} />
              <p>
                This is a single-user MVP, not an OS sandbox. It includes opt-in
                approved command execution, but no remote Claude web connector,
                automatic model-triggered tests, parallel editing, or bundled
                free model. External model calls require network access to the
                provider; this preview’s network may restrict them.
              </p>
            </div>
          </div>
          <footer className="modal-footer">
            <span>Make something that matters.</span>
            <button className="button primary" onClick={() => setModal(null)}>
              Let’s build <ArrowRight size={14} />
            </button>
          </footer>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <span className="toast-icon">
            <Check size={14} />
          </span>
          <span>{toast}</span>
          <button
            className="icon-button"
            onClick={() => setToast("")}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
function TreeNode({ node, level, active, onSelect, filter }) {
  const [expanded, setExpanded] = useState(true);
  const match = (n) =>
    n.name.toLowerCase().includes(filter.toLowerCase()) ||
    n.children?.some(match);
  if (filter && !match(node)) return null;
  return (
    <>
      <button
        className={`tree-node ${active === node.path ? "selected" : ""}`}
        style={{ paddingLeft: 13 + level * 13 }}
        onClick={() =>
          node.type === "directory" ? setExpanded(!expanded) : onSelect(node)
        }
        title={node.path}
      >
        {node.type === "directory" ? (
          <>
            {expanded || filter ? (
              <ChevronDown size={12} />
            ) : (
              <ChevronRight size={12} />
            )}
            <Folder size={14} />
          </>
        ) : (
          <>
            <span className="tree-spacer" />
            {node.name.endsWith(".md") ? (
              <FileText size={14} className="file-md" />
            ) : (
              <FileCode2
                size={14}
                className={
                  node.name.endsWith(".css") ? "file-css" : "file-html"
                }
              />
            )}
          </>
        )}
        <span>{node.name}</span>
      </button>
      {node.type === "directory" &&
        (expanded || filter) &&
        node.children?.map((child) => (
          <TreeNode
            key={child.path}
            node={child}
            level={level + 1}
            active={active}
            onSelect={onSelect}
            filter={filter}
          />
        ))}
    </>
  );
}

class WorkspaceBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="loading-screen">
        <Mark />
        <h2>Let’s get your workspace back.</h2>
        <p>
          The interface hit an unexpected error. Saved project files remain on
          the runtime. Reload, then check Activity before restarting any task.
        </p>
        <button
          className="button primary"
          onClick={() => window.location.reload()}
        >
          Reload workspace
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")).render(
  <WorkspaceBoundary>
    <App />
  </WorkspaceBoundary>,
);

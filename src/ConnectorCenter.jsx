import React, { useState, useEffect } from "react";
import {
  Plug,
  Link,
  ShieldCheck,
  Youtube,
  Camera,
  Users,
  Settings2,
  Loader2,
} from "lucide-react";
import { api, platform } from "./transport";

export default function ConnectorCenter({ notify, onModels }) {
  const android = platform() === "android";
  const [allowDelegation, setAllowDelegation] = useState(false);
  const [relay, setRelay] = useState(null),
    [requests, setRequests] = useState([]);
  const [url, setUrl] = useState(""),
    [token, setToken] = useState(""),
    [working, setWorking] = useState(false),
    [error, setError] = useState("");
  const refresh = async () => {
    if (!android) return;
    try {
      const [r, q] = await Promise.all([
        api("/relay/config"),
        api("/relay/requests"),
      ]);
      setRelay(r);
      setRequests(q);
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    refresh();
    if (!android) return;
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, []);
  const act = async (action) => {
    setWorking(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  };
  return (
    <div className="connector-center">
      <header>
        <span className="section-eyebrow">YOUR ACCOUNTS & TOOLS</span>
        <h1>Connections, without the guesswork.</h1>
        <p>
          Connect a service, choose its permissions, and keep control over every
          external action.
        </p>
        <button className="button secondary" onClick={onModels}>
          <Settings2 size={16} />
          AI models & lead agent
        </button>
      </header>
      <section className="integration-card">
        <div className="integration-title">
          <Link size={24} />
          <div>
            <h2>Claude app · phone workspace</h2>
            <span>
              {relay?.running
                ? relay.lastError
                  ? "Bridge retrying — see error"
                  : "Phone bridge running · Claude client not verified"
                : relay?.configured
                  ? "Pairing saved · bridge stopped"
                  : "HTTPS relay setup required"}
            </span>
          </div>
        </div>
        <p>
          Chat in the regular Claude app. Its MCP connector can read this paired
          project, propose changes, and request commands. File edits and
          commands require approval in Forge. This is separate from manual
          copy-and-paste.
        </p>
        <div className="notice">
          <ShieldCheck size={18} />
          <p>
            This development bridge is single-user. It requires a deployed HTTPS
            relay and two distinct tokens: one for the phone and one for Claude.
            It is not a one-click hosted OAuth service yet. Background limits
            apply; keep Forge reachable. No third-party account is connected
            merely by saving this form.
          </p>
        </div>
        {android ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                await api("/relay/config", {
                  method: "POST",
                  body: { url, token, allowDelegation },
                });
                setToken("");
                notify(
                  "Pairing saved. Add the relay /mcp URL to Claude with its separate MCP bearer token.",
                );
              });
            }}
          >
            <label className="field-label">
              Relay HTTPS origin
              <input
                className="input"
                aria-label="Relay HTTPS origin"
                type="url"
                placeholder="https://your-relay.example"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
            </label>
            <label className="field-label">
              Device pairing token
              <input
                className="input"
                aria-label="Device pairing token"
                type="password"
                autoComplete="off"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                minLength={32}
                required
              />
            </label>
            <p className="fine-print">
              Pairing is pinned to the currently selected project. Re-pair
              explicitly after changing projects. Pairing credentials are
              encrypted with Android Keystore.
            </p>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={allowDelegation}
                onChange={(e) => setAllowDelegation(e.target.checked)}
              />
              Allow Claude up to 4 specialist API/local tasks using my currently
              configured connections and provider credits for this pairing. The
              lead must review their suggestions.
            </label>
            <div className="integration-actions">
              <button className="button primary" disabled={working}>
                {working ? (
                  <Loader2 size={15} className="spin" />
                ) : (
                  <Plug size={15} />
                )}
                Pair this project
              </button>
              {relay?.configured && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={working}
                  onClick={() =>
                    act(() =>
                      api("/relay/config", { method: "DELETE", body: {} }),
                    )
                  }
                >
                  Disconnect phone bridge
                </button>
              )}
            </div>
          </form>
        ) : (
          <p>
            Pairing is available in the Android build. Deploy the relay using{" "}
            <code>npm run relay</code>; see docs/CLAUDE-ANDROID-MCP.md for
            configuration.
          </p>
        )}
        {relay?.configured && (
          <p className="fine-print">
            Saved: {relay.url} · {relay.workspace}
            <br />
            Last successful poll:{" "}
            {relay.lastPoll
              ? new Date(relay.lastPoll).toLocaleString()
              : "not yet"}
          </p>
        )}
        {relay?.lastError && (
          <p role="alert" className="error-box">
            {relay.lastError}
          </p>
        )}
        <ol className="connector-steps">
          <li>
            Deploy the relay behind HTTPS on port 443. Never use a public
            unauthenticated endpoint.
          </li>
          <li>Pair the phone with the device token above.</li>
          <li>
            In Claude custom connectors, add the relay's <code>/mcp</code> URL
            and its separate bearer credential where supported. If your client
            requires OAuth, this development relay is not compatible yet.
          </li>
          <li>
            Enable the connector in your Claude conversation, ask it to list
            files, and verify the result before allowing proposals.
          </li>
        </ol>
      </section>
      <section className="integration-card">
        <h2>Requests waiting for you</h2>
        <p>
          Only approve commands you understand. They run as Forge's app user,
          not in a security sandbox.
        </p>
        {!requests.filter((r) => r.status === "pending").length && (
          <p className="fine-print">No pending command requests.</p>
        )}
        {requests
          .filter((r) => r.status === "pending")
          .map((r) => (
            <div className="approval-request" key={r.id}>
              <code>{r.command}</code>
              <p>{r.root}</p>
              <button
                className="button secondary"
                disabled={working}
                onClick={() =>
                  act(() =>
                    api(`/relay/requests/${r.id}`, {
                      method: "POST",
                      body: { approved: false },
                    }),
                  )
                }
              >
                Reject
              </button>
              <button
                className="button primary"
                disabled={working}
                onClick={() => {
                  if (
                    window.confirm(
                      `Run this exact command with Forge's permissions?\n\n${r.command}`,
                    )
                  )
                    act(() =>
                      api(`/relay/requests/${r.id}`, {
                        method: "POST",
                        body: { approved: true },
                      }),
                    );
                }}
              >
                Approve & run
              </button>
            </div>
          ))}
      </section>
      <div className="integration-grid">
        {[
          [
            Youtube,
            "YouTube",
            "Channel access and video uploads need a registered Google OAuth app, consent setup and a publishing backend.",
          ],
          [
            Camera,
            "Instagram",
            "Publishing needs an eligible professional account, Meta app permissions and an approved authorization flow.",
          ],
        ].map(([Icon, name, description]) => (
          <section className="integration-card" key={name}>
            <div className="integration-title">
              <Icon size={25} />
              <div>
                <h2>{name}</h2>
                <span>Not implemented / not connected</span>
              </div>
            </div>
            <p>{description}</p>
            <p className="fine-print">
              No fake sign-in: account management and publishing are unavailable
              until the adapter is implemented and configured. Do not paste
              account passwords or session cookies into Forge.
            </p>
          </section>
        ))}
      </div>
      <section className="integration-card">
        <Users size={23} />
        <h2>A lead and a focused team</h2>
        <p>
          Choose your active API/local model as the lead, enable Team mode in
          chat, and let it assign specialist tasks. It reviews results before
          proposing edits. This does not convert a regular Claude chat
          subscription into an API key.
        </p>
        <button className="button secondary" onClick={onModels}>
          Configure model connections
        </button>
      </section>
      {error && (
        <div className="error-box" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

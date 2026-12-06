# Remote Forge host

A remote host is a computer you control running the Node runtime. You do not need a rented server for local desktop or standalone Android use. This is a **single-user trusted host**, not a safe multi-user cloud IDE.

## Required setup

1. Install Node 22.12+, check out Forge, run `npm ci` and `npm run build`.
2. Choose a dedicated OS account and a narrow workspace parent.
3. Generate independent random secrets locally. Never paste them into issues/chat or put them in command URLs.
4. Configure a private environment file, readable only by the server account:

```dotenv
FORGE_BIND=127.0.0.1
PORT=3000
FORGE_ALLOWED_ROOT=/srv/forge/projects
FORGE_WORKSPACE=/srv/forge/projects/my-project
FORGE_DATA_DIR=/srv/forge/private-state
FORGE_ACCESS_TOKEN=replace-with-your-own-long-random-value
# Optional: 64 hex characters, stored separately from state backups
# FORGE_VAULT_KEY=replace-with-a-separate-random-value
# Optional and dangerous; leave off unless required
FORGE_ENABLE_COMMANDS=0
```

Use your system's permissions manager to restrict these paths. Start with `npm start` under a supervised service. Provision your own service manager, backups, monitoring, and OS updates. Do not commit the environment file.

## HTTPS and network controls

Expose the runtime only through a trusted HTTPS gateway or private VPN/access network. Example **Caddy** configuration, after installing/configuring Caddy independently:

```caddyfile
forge.your-real-domain.example {
    reverse_proxy 127.0.0.1:3000
}
```

Replace the example hostname with your actual domain and configure DNS/firewall/TLS according to your gateway's documentation. Forge does not provision these resources. Restrict public reachability where possible; a bearer token is not a full organizational identity/access system. Do not disable TLS verification to make an untrusted certificate work.

The desktop client supports an origin-only URL such as `https://forge.your-real-domain.example`, not a `/forge` subpath. It refuses HTTP, embedded credentials, redirects, and hosts that do not advertise configured token authentication.

## Connect

Desktop app → Apps & devices → Connect remote host. Enter the HTTPS origin and token. In a browser, open that HTTPS origin directly and enter the token on the startup screen; cross-origin browser API access is not enabled.

The host receives all API keys entered in remote mode, prompts, file contents, and approved commands. Trust its OS administrator. The client never silently forwards your local connections or conversations.

## Hard boundaries

- One OS user / one trusted human, no tenant isolation.
- `FORGE_ALLOWED_ROOT` protects Forge file APIs, not externally executed commands or CLIs.
- Shell execution is opt-in and runs with the host user's privileges; filtering environment variable names is defense in depth, not isolation.
- Keep the state directory and vault key separate and secure. Checkpoints/history contain source code; encrypt host disks/backups if needed.
- Reverse-proxy headers must come from a trusted proxy. Origin checks are not a substitute for token auth, TLS, and network restrictions.
- No automated device pairing, token rotation UI, relay, rate-limited login service, or audit-grade tamper-resistant logging is implemented.

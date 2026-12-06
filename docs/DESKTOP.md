# Desktop app

## Build

Requires Node 22.12+ and the platform tooling needed by Electron Builder. Build on each target OS rather than assuming cross-compilation works.

```sh
npm ci
npm run desktop:dev
npm run desktop:pack
npm run desktop:dist
```

Targets: Windows NSIS installer, macOS DMG, Linux AppImage. Outputs go to ignored `release/desktop/`. The manual GitHub installer workflow builds target-OS artifacts without publishing releases. Unsigned installer builds have passed on all three CI target OSes; see BUILD-RESULTS.md. Installation/runtime testing and production signing remain separate release gates.

A packaged application includes Electron's Node runtime, server code, frontend assets, and production dependencies. Node does not have to be installed separately by the end user. Installed coding CLIs and local model services are still separate requirements.

## Local mode

The main process starts the Node server on an ephemeral **loopback-only** port with a random per-launch token. It creates a starter project under your Documents/Forge Projects directory and stores private app state under Electron's user-data directory. Folder changes remain subject to the host's allowed-root policy.

The renderer has no Node integration; context isolation and sandboxing are enabled. A narrow preload API brokers API requests and the native folder dialog. IPC rejects senders outside the main trusted local frame. Untrusted web pages are not loaded inside the privileged window. External HTTPS links open in the system browser.

The local desktop runtime leaves shell execution **off by default**. If you explicitly opt in with `FORGE_ENABLE_COMMANDS=1` before launching, Run command still requires per-command approval. Use API-agent proposals for reviewed changes.

## Remembered provider keys

Provider keys are session-only until you check the encrypted-storage option. Where available, Electron safeStorage protects the vault key through the OS credential backend; the server encrypts provider secrets with AES-256-GCM. Linux's `basic_text` fallback is rejected. If no secure credential backend is available, use session-only keys.

Do not delete the desktop vault.key file or reset its OS keychain access unless you intend to lose remembered secrets. Keep device backups protected. Task histories and source checkpoints are private files but are not encrypted by this vault; use OS disk encryption as appropriate.

## Remote mode

Open **Apps & devices → Connect remote host**. Enter an HTTPS origin and its access token. The main process verifies the host's bootstrap response and authentication capability before switching. No local API keys or task history are copied to the remote host. New remote tasks use that host's connections and files.

- HTTPS with normal certificate validation is required.
- URL credentials, redirects, query strings, fragments, and subpath deployments are rejected.
- Remote tokens are kept only in the desktop main process's memory.
- Host switching requires saving local editor changes/stopping active UI tasks first.
- Disconnecting does not terminate work already running remotely.
- The renderer continues loading trusted local UI assets; remote HTML is never placed in the privileged Electron window.

See REMOTE.md for the host setup. There is no relay, automatic discovery, account system, VPN, or public multi-user service in this implementation.

## Before distribution

Test the packaged app on the actual OS/architecture: packaged resource resolution, user-data permissions, cold starts, folder picker, local port/auth isolation, secureStorage behavior, external links, remote certificate failures, application close with active processes, uninstall/upgrade behavior, and installer launch. macOS notarization/Windows trusted signing need your own accounts/certificates. There is no auto-updater yet.

Electron Builder currently brings moderate development-only glob dependency advisories. The production runtime dependency audit is separate. Resolve or formally assess packaging-tool advisories before treating artifacts as production releases; do not apply incompatible major overrides just to hide audit output.

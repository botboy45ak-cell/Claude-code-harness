# Architecture and trust boundaries

```text
React interface
  ├── browser: same-origin HTTP → Node host
  ├── Electron: isolated preload IPC → main-process HTTP broker → local/HTTPS host
  └── Android: asynchronous JavascriptInterface → Java on-device engine

Node host / Android engine
  ├── workspace text tools → file and path checks
  ├── API provider loop → read/list/propose only
  ├── proposal approval → conflict check → checkpoint → write
  ├── task history → private runtime storage
  └── explicit execution
        ├── Node: opted-in shell / separately confirmed installed CLI
        └── Android: built-in sh + binary-preserving snapshot → reviewed text proposals
                     optional Termux RUN_COMMAND → text snapshot → reviewed proposals

Separate Node stdio MCP server → compatible external client
```

## Provider calls

The selected runtime owns the connection. The frontend does not store API keys in localStorage and does not make direct provider fetches. OpenRouter/OpenAI-compatible calls use Chat Completions tool calls; Anthropic uses Messages tool_use/tool_result blocks. Provider/model availability is not guaranteed. There is no fallback to a second provider, hidden subscription proxy, or model training.

Agent tools never automatically execute a shell. `propose_file` stages complete UTF-8 file contents. User-approved shell execution, installed agents, and opt-in immediate MCP writes are distinct trust boundaries. Their filesystem access can bypass proposal review.

## Desktop

The Electron renderer uses trusted local production assets, has no Node integration, and exposes only narrowly scoped preload methods. Main-frame sender/origin checks guard IPC. Remote mode changes the main-process API target, not the loaded renderer origin. HTTPS certificate validation remains on; credentials are not placed in remote URLs or renderer storage.

The child Node backend loads unpacked server/production dependencies and listens on loopback with a random access token. Packaged-file resolution and OS keychain behavior still require target-platform testing.

## Android

The WebView serves bundled assets under a fixed virtual HTTPS origin; file/content access and mixed content are disabled. Foreign navigations do not gain the native bridge. The native API is asynchronous, bounded, and only implements known routes. Network calls and app-private files are handled in Java; there is no hidden Node requirement.

Phone folders use explicit Android document-tree grants and private filesystem working copies. Sync compares SHA-256 baselines before planned writes, never propagates deletions, and preserves binary bytes. Providers are not transactional; concurrent outside changes or I/O failure can still cause partial sync. The app does not request blanket storage access.

The built-in command runner invokes Android’s installed `/system/bin/sh` with a bounded copy of project files, no deliberately passed model keys, a minimal environment and time/output limits. Only UTF-8 changes are proposed. This runs under Forge’s own UID: commands can potentially reach private state and network, so the snapshot is not a security sandbox. Cancellation terminates the direct process, not guaranteed detached descendants. No Node/Python/Git/Linux runtime is bundled.

Provider tasks run in a non-exported foreground service. State recovery marks unfinished tasks interrupted, never automatically re-spends inference. Android/vendor background policies still apply.

Termux has a separate app identity. Forge sends code snapshots through an explicit permission-gated service intent and receives results through an explicit one-shot mutable PendingIntent targeting a non-exported receiver. A mutable callback is necessary for Termux's result bundle; it is not a general exported receiver. Returned paths/content are revalidated and become human-reviewed proposals. Termux execution is not assumed to be secure against an approved malicious command.

## Persistence

Node state writes use private-directory permissions, a serialized atomic replace queue, and AES-256-GCM for explicitly remembered provider keys. Desktop protects the encryption key with OS safeStorage where secure. Android uses its private app directory and Android Keystore for remembered credentials. Source histories and task text are not encrypted by the provider-key vault. Use OS disk encryption and protected backups.

Checkpoint retention is bounded. Checkpoints capture only existing contents saved through Forge's file APIs; they do not snapshot whole repositories or every external change. Conflict checks reduce accidental overwrites but are not a hardened defense against another same-user process maliciously racing filesystem operations.

## Security assumptions

The human, host administrator, installed coding CLI, and approved command are trusted at their respective boundaries. Repository text and model responses are untrusted. No cross-user execution isolation or arbitrary-code sandbox is claimed. A production public service would need substantially different isolation, identity, authorization, quotas, observability, and operational controls.

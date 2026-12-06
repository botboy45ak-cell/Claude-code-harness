# Forge

**Your files. Your agents. Your choice.** A local-first coding workspace with a guided provider setup, file editor, reviewed agent changes, persistent task history, and checkpoints.

Forge is an independent project, not an official Claude or Antigravity product. It does not provide unlimited free inference or reuse chat subscriptions as unofficial model APIs.

## Choose your runtime

| Runtime             | Implementation                                                                                                                                                     | Validation status                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Browser / Node host | Local files, API tool loops, MCP server, CLI adapters, checkpoints, approved commands                                                                              | Node and browser tests run in this workspace                                                                                       |
| Desktop             | Electron client, bundled local Node runtime, folder picker, OS-keychain-backed optional vault, HTTPS remote-host switch                                            | Windows/macOS/Linux installer builds passed in CI; installation/runtime validation still required                                  |
| Android             | Java on-device backend, phone-folder working copies/sync, binary-preserving import/export, API agent loop, Keystore vault, built-in Android shell; optional Termux | Android build/lint and 11 native emulator tests passed at recorded commits; physical-device/live-account validation still required |

**Android is not a remote-only companion.** Its Java backend implements file tools and model requests on the phone. It does not depend on the Node server or desktop. Built-in Android shell commands, editing and API-backed tasks do not require Termux. Phone folders use an explicit-sync working copy, not a live mount. Binary assets are preserved; the editor handles UTF-8 text, not arbitrary document formats. No Node/Python/Git toolchain, desktop CLI, full Linux distribution or offline inference engine is bundled into the APK. See [the outstanding full-runtime work](docs/ANDROID-RUNTIME-PLAN.md).

**[Download the CI-built development artifacts](docs/BUILD-RESULTS.md)** for Windows, macOS, Linux, and Android. No production-signed release is published. These artifacts expire under GitHub retention and still require runtime/device validation.

## Agent teams and Android connectors

Team mode lets the selected API/local model act as the lead and delegate to up to two configured specialists. Worker suggestions remain isolated until the lead stages its reviewed result. See [AGENT-TEAMS.md](docs/AGENT-TEAMS.md) for budgets, costs and the distinction between an Anthropic API lead and the regular Claude app.

The Android update adds bottom navigation, native inset handling, chat attachments, a Connectors area and a [deployable single-user MCP bridge](docs/CLAUDE-ANDROID-MCP.md). It is bearer-authenticated, not a hosted one-click OAuth service. **YouTube/Instagram publishing, web tools, bundled Node/Python/Git and general automation pipelines are not implemented.** The [queue status](docs/ANDROID-WORK-QUEUE.md) records the unfinished work; these are not represented as connected or complete.

## Run the browser workspace

Requires **Node.js 22.12+** and npm.

```sh
npm install
npm run dev
```

Open **http://localhost:3000**. Use the included starter or **Open folder** to select an existing folder. In a hosted preview, files are on the preview server, **not your laptop**.

```sh
npm run build
npm start
```

Production startup is cross-platform. Fonts are bundled locally. All browser requests use relative API routes; the UI does not try to contact your browser's localhost backend.

## Desktop and Android

- **[Desktop build and local/remote modes](docs/DESKTOP.md)**
- **[Independent Android build and Termux setup](docs/ANDROID.md)**
- **[Secure remote-host deployment](docs/REMOTE.md)**
- **[Architecture and trust boundaries](docs/ARCHITECTURE.md)**
- **[Release gates and remaining work](docs/RELEASE-CHECKLIST.md)**

Quick commands:

```sh
# Desktop: build on the target OS
npm run desktop:dev
npm run desktop:dist

# Android: requires JDK 17, Android SDK 35, and Gradle 8.11.1
npm run android:assets
gradle -p android assembleDebug
```

GitHub Actions has successfully built the Android debug APK and the three desktop installers. See BUILD-RESULTS.md for exact runs and source commits; the artifact download links are temporary. Production signing credentials are intentionally not stored here.

## Intelligence connections

Add multiple connections, then select **one per task**. No silent fallback or automatic cross-provider sharing.

| Connection                    | What it does                                                          | Important boundary                                                                   |
| ----------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| OpenRouter, Anthropic, OpenAI | Runs the runtime's agent tool loop with your API key                  | Usage, models, quotas, and tool support depend on your provider                      |
| Claude Code CLI               | Launches the official installed CLI in read-only planning mode        | Requires separate installation/login; no writes through this adapter yet             |
| Antigravity CLI               | Launches a compatible official installed CLI                          | Follows its own permissions and may change files without Forge review                |
| Local model endpoint          | Calls a loopback OpenAI-compatible tool-capable service               | No inference runtime/model is bundled; Android needs a separately compatible service |
| Claude via MCP                | Compatible desktop clients call the standalone local stdio MCP server | Not a remote Claude web connector or a model backend for Forge chat                  |
| Manual handoff                | Copy task/current file to a chat app, review and paste its code back  | Not autonomous, and free-account limits still apply                                  |

Provider setup includes editable model IDs and instructions. Defaults are suggestions, not promises of availability. A saved configuration is **not** a verified connection; the first task performs a real call and reports errors. Paid-provider and authenticated CLI execution still need testing with your accounts. Network restrictions in a hosted preview may block model endpoints.

### File approvals and execution

API agents can list/read files and propose complete file contents. Proposals **do not write files**. Review the before/after content, then approve or reject. Approval checks for changes on disk. There is a 12-step agent-loop limit and a two-minute timeout per provider request.

**Run command** is a separate explicit approval flow, not an automatically callable model tool:

- **Node/desktop host:** disabled unless `FORGE_ENABLE_COMMANDS=1`. Commands run as the OS user and bypass file-review controls. Two-minute timeout, output cap, cancellation, and filtered sensitive environment variables are implemented. This is not an OS sandbox.
- **Android:** requires compatible Termux, its RUN_COMMAND permission, Python, and `allow-external-apps=true`. Commands run on a bounded text snapshot; returned text changes become approval proposals. No automatic deletion or binary import. Termux has its own filesystem and permissions. Stopping Forge stops waiting; stop the external command in Termux if necessary.

## Persistence, privacy, and recovery

- Connection metadata, task output/prompts/proposals, and checkpoints are private files on the selected runtime. They can contain sensitive project content. Protect the device and host disk.
- API keys are **session-only by default**. To remember a key, explicitly select encrypted storage. Desktop uses an OS-protected vault key when a secure keychain backend exists; Android uses Android Keystore. A Node host requires a configured `FORGE_VAULT_KEY`.
- Keys are excluded from public connection responses and are not written to browser local storage. Remote desktop tokens stay in main-process memory and are cleared when disconnected or closed.
- Reloaded task history is available in **Activity**. Interrupted work is never silently retried. Node periodically saves active progress; an abrupt crash can lose the most recent unsaved progress. On Android, the OS can still stop the app.
- Existing file content is checkpointed before Forge editor saves and approved proposals. Keep up to 40 snapshots per workspace. Restore requires a fresh content match. External shell/CLI/MCP writes are not automatically checkpointed.
- Hosted APIs receive prompts and any files read by the agent. Only use providers and remote hosts you trust.

## Configuration

Copy `.env.example` to `.env` if needed. Do not commit it.

| Variable                | Purpose                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `PORT`                  | HTTP port; default `3000`; `0` chooses an available port                                                           |
| `FORGE_BIND`            | Bind address; default `0.0.0.0` for hosted preview compatibility; use `127.0.0.1` on a private host behind a proxy |
| `FORGE_WORKSPACE`       | Initial existing folder; defaults to `examples/starter`                                                            |
| `FORGE_ALLOWED_ROOT`    | Allowed parent for folder selection; default OS home                                                               |
| `FORGE_DATA_DIR`        | Private state/checkpoint directory; default `~/.forge/state`                                                       |
| `FORGE_ACCESS_TOKEN`    | Bearer token; **required before exposing a host beyond a trusted local environment**                               |
| `FORGE_VAULT_KEY`       | Optional 64-hex-character AES-256 vault key; keep outside the state directory and back it up securely              |
| `FORGE_ENABLE_COMMANDS` | Explicit `1` to enable user-approved shell commands; default off                                                   |
| `FORGE_MCP_WRITE`       | Explicit `1` enables immediate MCP writes; default read-only                                                       |

Generate local random secrets yourself, without putting them in chat:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### MCP example

Add to a compatible local client's MCP configuration and restart that client:

```json
{
  "mcpServers": {
    "forge": {
      "command": "node",
      "args": ["/absolute/path/to/forge/server/mcp.mjs"],
      "env": {
        "FORGE_WORKSPACE": "/absolute/path/to/project"
      }
    }
  }
}
```

Tools default to `list_files` and `read_file`. Add `"FORGE_MCP_WRITE": "1"` to explicitly expose `write_file`. **These writes are immediate, bypass the UI proposal flow, and are not automatically checkpointed.** Require user approval in the calling client. Refresh/reopen files in Forge after external changes. The standalone stdio server requires Node and is not included as an Android MCP client.

## Verification

```sh
npm test
npm run test:termux
npm run build
npm run format:check
npm audit --omit=dev
```

With Forge running in another terminal:

```sh
npx playwright install chromium
npm run test:browser
```

Browser tests use a disposable-workspace convention and create `.forge-browser-test-*.txt` files. Set `FORGE_WORKSPACE` and `FORGE_DATA_DIR` to disposable locations for testing. Optional browser-test variables: `FORGE_TEST_URL`, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

The suite covers filesystem boundaries, encryption, private persisted metadata, restart recovery, command approval/cancellation, checkpoint conflicts, provider tool loops with mocks, HTTP proposal review, real MCP stdio, browser workflows, and the exact Termux snapshot script. Android UI bridge simulation does not replace native execution tests. Instrumentation tests and platform builds must run in the documented environments before release.

## Limits

Single-user, one active task per runtime. Text editing is bounded to 512 KB, file trees to 1,500 entries/5 recursion levels/200 entries per directory. Common credential paths, symlinks, dependency/build folders, and Git internals are excluded. These checks are not an OS sandbox or protection against every concurrent filesystem race.

Not included: multi-user hosting, automatic billing/routing, full VS Code language services, debugger, bundled offline model, native Android Gradle/SDK build chain inside the app, Android remote MCP client, automatic updater, or tested/signed public releases. See the release checklist instead of assuming every platform feature has been validated.

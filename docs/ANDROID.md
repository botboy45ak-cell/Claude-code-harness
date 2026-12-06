# Independent Android runtime

## What it is

The APK uses the bundled React interface in a restricted WebView and a **Java backend on the device**, not a localhost Node server and not a remote desktop connection. `src/transport.js` calls an asynchronous native bridge. Files stay under Forge's private app storage. Hosted model requests use Android networking and your selected credentials.

Implemented source paths:

- `MainActivity`: trusted local assets, native API bridge, project ZIP import/export, clipboard, external-link handling.
- `Workspace`: project paths, size limits, protected paths, symlink checks, atomic text writes, bounded tree listings and snapshots.
- `ForgeEngine`: provider configuration, OpenAI-compatible/Anthropic tool loops, staged proposals, persistent jobs, conflict checks, checkpoint restore.
- `CredentialVault`: Android Keystore AES-GCM encryption for explicitly remembered keys.
- `AgentService`: foreground task notification, no automatic restart/retry, timeout/interruption handling.
- `PhoneProjects`: persisted phone-folder links, binary-preserving working copies and explicit conflict-checked sync.
- `NativeCommandRunner`: in-app Android shell with reviewed text diffs.
- `TermuxRunner` / `TermuxResultReceiver`: optional approved snapshot execution and reviewed change import.

**Status:** the debug APK and instrumentation APK compile, and Android lint passes in GitHub Actions. See BUILD-RESULTS.md for the exact runs/artifact. Seven native instrumentation tests passed on an Android 15 emulator at the recorded source commit; see BUILD-RESULTS.md. The local coding sandbox has no Android SDK, and physical-device behavior still needs validation.

## Build and install

Requirements: JDK 17, Android SDK platform 35/build tools, Gradle 8.11.1, Node 22.12+, npm. Android Studio can open the `android` directory after preparing the assets. There is no checked-in Gradle wrapper binary; install the documented Gradle version or use the GitHub workflow.

```sh
npm ci
npm run android:assets
gradle -p android assembleDebug lintDebug assembleDebugAndroidTest
```

Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

**Before upgrading a development build:** export your projects. CI debug signing keys may differ between runners, in which case Android refuses an in-place update. Do not uninstall until unsynced work is exported or synced; uninstall removes private copies and credentials.

```sh
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

You can also transfer the debug APK to your device and explicitly permit installation from that source. A debug APK is development-signed, debuggable, and **not a production release**. Avoid real secrets on an untrusted or rooted device. Release signing requires your own protected keystore and a tested signing pipeline; no signing secret belongs in Git.

The `Checks` workflow builds a debug APK artifact once these changes are pushed and CI succeeds. The manual installer workflow can run API 35 emulator tests. Neither happens merely by writing these files.

## First run

1. Open Forge; allow task notifications if you want visible foreground progress.
2. Add an API connection and select a valid tool-capable model. Remembering a key is optional and uses Keystore encryption.
3. Open the on-device `welcome` project, or use **Device tools → Open phone folder** / **Import files** / **Import project ZIP**. A phone folder uses an explicit-sync working copy, not a live mount.
4. Send a task. Inspect returned proposals and approve each file change.
5. Export your project regularly. Uninstalling Forge removes its private files and Keystore credentials.

ZIP imports create a new project instead of merging over an existing project. They reject traversal/protected paths and enforce entry, file-size, and aggregate-size limits. Exports omit credential paths, dependencies/build folders, symlinks, and `.git`; raw asset bytes are preserved. Import/export uses Android's document picker: no all-files storage permission is requested.

## Optional Termux execution

Install a compatible official Termux distribution with package `com.termux`, launch it once, then run in Termux:

```sh
pkg update
pkg install python nodejs git
mkdir -p ~/.termux
echo 'allow-external-apps=true' >> ~/.termux/termux.properties
termux-reload-settings
```

Review what enabling external commands means. Forge requests `com.termux.permission.RUN_COMMAND`; grant it in Android's permission dialog/app settings. Different Termux builds/distribution channels may behave differently. No desktop Claude Code/Antigravity compatibility is assumed.

In Forge:

1. Choose **Run command**.
2. Inspect the exact command and approval warning.
3. Approve it. Forge passes a text-only snapshot (maximum 160 KB) to Termux's Python runner via its explicit service API.
4. The runner creates a unique directory under Termux's `~/.forge-mobile/`, executes for up to 120 seconds, and returns bounded output/changed UTF-8 files.
5. Changed/new text files are proposals. Approve them before they reach the Forge project. Deletions, binaries, secret files, dependency trees, and symlinks are not imported.

The two apps have separate storage identities. Forge does not pass model keys to Termux. The approved command still has **Termux's own access** and network capabilities; it is not sandboxed to the snapshot directory. Do not run untrusted commands. Snapshot directories remain in Termux for inspection and need periodic manual cleanup.

**Cancellation:** stopping a Termux task in Forge stops waiting and ignores late imports. It does not guarantee termination of an external Termux process. Stop that command in Termux itself. The runner terminates its process group on its own timeout, but child processes that deliberately detach can survive.

## Platform limitations

- Android 8.0+ is the minimum; a recent Android System WebView is required.
- Foreground services improve visibility, not guaranteed endless background execution. Vendor battery settings and OS limits can interrupt work. Reopen and inspect saved tasks; work is never silently retried.
- The built-in Android shell needs no Termux. No Node/Python/Android SDK/Docker is embedded in the APK; additional Termux-supported tools remain optional and separately installed.
- No bundled offline model. The local-endpoint option only connects to an already running, separately compatible loopback model service. Desktop Ollama installation is not promised to work on Android.
- Android's standalone runtime does not run the Node stdio MCP server or provide a remote MCP client yet. Manual Claude handoff is available; the regular Claude app is not used as a free hidden model API.
- ZIP text-project workflows are bounded; this is not a replacement for a full desktop build environment.

## Required native validation

```sh
gradle -p android connectedDebugAndroidTest
```

Run on emulator/device with tests for traversal, ZIP slip and Keystore round trips. Also test: keyboard/insets, notification denial, foreground/background/force-stop, import/export cancellation, provider errors, task interruption, Termux permissions/disabled external commands/result callbacks, stale proposal conflicts, app upgrades, and uninstall/data-loss behavior. These checks remain release gates until actually executed.

## Phone folders and mixed assets (new development work)

The Android code now adds **Open phone folder** (Storage Access Framework), **Import files (any format)** with multiple selection, and **Sync to phone folder** in Device tools. No all-files permission is requested. Android may prohibit selecting storage roots, Downloads roots, Android/data, or other apps' private directories. Provider access is limited to what the system picker grants.

A selected folder is copied into an app-private working directory so project tooling can use real filesystem paths. **It is not a live mount.** Changes are saved to that copy first. Explicit Sync writes new/changed files back to the granted phone folder, with SHA-256 conflict checks against the imported baseline. It does not propagate deletions. Reopen the folder into a new copy to pull changes from outside Forge; existing copies are retained. Save the editor and export a backup before switching or refreshing.

Sync preflights intended writes and rechecks each destination. Android document providers do not expose atomic compare-and-swap or multi-file transactions: outside edits can race the final write, and provider failure can leave a partial write. Verified writes are recorded individually. If sync reports an error, inspect both copies before retrying. Do not use this workflow as a substitute for backups or Git.

Folder/ZIP/file imports preserve raw bytes: images, PDF/office files, fonts, archives, and arbitrary extensions are not decoded/re-encoded as text. Text editing supports valid UTF-8 under 512 KB, independent of source extension. Known binary/document types, non-UTF-8 files and oversized text show a read-only asset/size notice. **There is no built-in PDF/office/image renderer yet.** Limits are 16 MB per imported file, 256 MB aggregate and 5,000 entries. Existing protected-path/dependency exclusions still apply. Multiple-file import creates a new workspace and rejects duplicate names instead of overwriting them.

## Built-in shell (no Termux dependency)

**Run command → Built-in Android shell** launches `/system/bin/sh` inside the Forge app with a bounded project snapshot, including binary assets. This uses Android's existing shell/system tools, not downloaded executables. Tool availability varies by device. `pwd`, `ls -la`, `find . -type f`, shell scripts and many toybox utilities are usable without another app. No model key is deliberately added to the child environment.

Execution requires approving the exact command. It has a two-minute limit and bounded merged output. New/changed UTF-8 files return as proposals for review, not automatic edits; deletions and binary output changes are not applied. The snapshot is cleaned up after the command. This is not an interactive PTY or a persistent terminal session.

**Security:** the command runs under Forge's UID, not an isolated OS sandbox. It can potentially access Forge's private files/state and network even though its working directory is a snapshot. Approval is for trusted commands only. Stop terminates the immediate shell; deliberately detached children are not guaranteed to stop. Force-stop Forge if needed. A complete isolated runtime requires a separate brokered execution architecture.

This removes Termux as a requirement for basic commands. It does **not** bundle Node/npm, Python/pip, Git, compilers, a package manager, a Linux distribution, Docker, or desktop Claude Code. Those are still outstanding work, not hidden behind a misleading "complete harness" label. See ANDROID-RUNTIME-PLAN.md for that gap.

Tests added cover mixed binary ZIP round trips, strict UTF-8 handling, document names, actual system-shell execution with staged changes, and SAF provider sync/conflicts. Consult BUILD-RESULTS.md/current CI before assuming the new tests or APK have passed. Native picker/grant persistence and actual provider behavior still need device tests.

## Chat attachments, teams and connector bridge

Chat now offers a private multi-file attachment library, separately scoped per project (up to 30 stored files, 100 MB/file and 250 MB aggregate). Select up to eight per task. Valid UTF-8 under 200 KB is extracted. Supported image MIME types up to 2 MB are forwarded as vision inputs; PDFs up to 5 MB are forwarded as Anthropic document inputs. Total forwarded media is bounded. The chosen model/provider must support the content or it may reject the request. Audio/video/office and other unsupported extraction formats are **metadata-only**, not secretly converted or understood.

Attachment files are not included in project ZIP export and remain in app-private storage; uninstalling removes them. Original phone files selected for copying are not deleted. Remove unused attachments from the library yourself. Model-forwarded contents leave the phone for the configured provider; team mode can forward them to specialists too.

Team mode is described in AGENT-TEAMS.md. The new **Connectors** page configures a development phone MCP bridge; see CLAUDE-ANDROID-MCP.md. This requires deployed HTTPS infrastructure and compatible bearer authentication. Google/Instagram OAuth, live social publishing, web-search/fetch tools, packaged runtimes and general automation pipelines are still unfinished, not hidden behind a connected badge.

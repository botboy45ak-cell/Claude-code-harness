# Release checklist — not a claim of completion

This change implements significant cross-platform source and workflows. A source implementation is not a validated installer or store release.

## Automated checks available here

- Node filesystem/path/secret guards and real MCP stdio tests.
- Provider-tool loops with mocked model responses and local HTTP model integration.
- File approval, checkpoint restore/conflicts, private metadata/encryption, restart recovery.
- Explicit command opt-in/approval, concurrency control, cancellation, saved output.
- Browser onboarding/editor/checkpoints/palette/platform flows and native-bridge UI simulation.
- Python tests for the exact Android Termux snapshot runner.
- Production frontend build and Android asset staging.
- Runtime dependency audit (`npm audit --omit=dev`).

## Must pass before distributing desktop installers

- [x] Build the installer workflow on Windows, macOS, and Linux (see BUILD-RESULTS.md).
- [ ] Install/launch each target OS and architecture; check packaged backend resources.
- [ ] Verify native folder selection and errors for folders outside the allowed parent.
- [ ] Verify safeStorage success, denied keychain access, and Linux insecure-backend rejection.
- [ ] Test local authentication/port isolation and no privileged remote page loading.
- [ ] Test real HTTPS host switching, invalid certificate/token, disconnect, restart, and network loss.
- [ ] Test process cleanup and data recovery on app close/crash.
- [ ] Resolve or assess Electron Builder's development-only glob advisories.
- [ ] Configure signing/notarization and verify signatures; no signing credentials in Git.
- [ ] Decide and implement a secure update/release mechanism (not included yet).

## Must pass before distributing an Android APK

- [x] Gradle SDK build, Android lint, and instrumentation APK compilation (see BUILD-RESULTS.md).
- [x] Android 15 emulator instrumentation tests (7: boundaries, ZIP slip, Keystore, mixed assets/UTF-8, snapshot guards, real in-app shell, SAF sync/conflicts); see BUILD-RESULTS.md.
- [ ] Real-device tests on supported Android/WebView versions and hardware.
- [ ] Keyboard, rotation, insets, back navigation, accessibility, and small-screen editing.
- [ ] Notification denial, force-stop, battery restrictions, foreground-service timeout/interruption.
- [ ] Real provider credentials, valid/invalid tool-capable models, quotas, timeouts, cancellation.
- [ ] Real document providers and persisted/revoked folder grants; partial sync failures, concurrent outside edits, cancellation, large/invalid archives, upgrades, and uninstall warnings.
- [ ] Termux: official compatible build, permission denial/grant, Python missing, external commands disabled, callback success/error, timeout, late result, and process cleanup.
- [ ] Verify no file change is imported without review and no key reaches Termux snapshots.
- [ ] Configure protected release signing and test installation/upgrades with the same key.
- [ ] Review distribution/store policies, foreground-service declarations, privacy policy, and licensing.

## Known intentionally absent features

No full language server/debugger, bundled Android Node/Python/model runtime, Android MCP client, automatic model-triggered shell, desktop Claude Code write mode, multi-user service, relay/device pairing system, automatic updater, or published signed release. These should be separate scoped work with tests, not silently advertised as finished.

## Honest verification record

Use command output from your actual environment. Passing a mocked provider test does not verify an authenticated account. Passing a native-bridge browser simulation does not compile or execute Java. Creating GitHub workflow files does not mean the workflows ran. The local sandbox lacks the Android SDK/Gradle and target-OS signing environments. SDK and unsigned packaging builds were subsequently run successfully in GitHub Actions; real-device/runtime/signing gates remain separate. See BUILD-RESULTS.md for actual evidence.

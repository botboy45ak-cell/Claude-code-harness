# Forge 0.2 development builds

These are **real GitHub Actions artifacts**, not placeholder download buttons. They are development builds, not production-signed or store-published releases. You may need to sign in to GitHub to download the artifact ZIP, then extract it.

## New Android work: phone folders, assets and no-Termux shell

The new Android implementation adds system folder-picker access via explicit-sync working copies, multiple-file import, binary-preserving project transport, read-only asset metadata and an in-app Android system-shell runner. It is still **not** the full Node/Python/Git/Linux harness; see ANDROID-RUNTIME-PLAN.md.

- [Seven Android 15 native tests passed](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47629733958), source `d36fdc8`. Includes actual shell execution without Termux and a real test ContentProvider exercising folder sync, new nested files, binary preservation and conflict refusal before planned writes. The provider is in the instrumentation APK only, not the delivered app.
- The source also checks that a document provider has not renamed a newly created sync destination. The final build/lint and seven-test emulator runs both passed at `d36fdc8`.
- Physical picker interaction, persisted/revoked permissions and third-party/cloud provider behavior remain unverified on real phones. Explicit sync is not an atomic/live mount, and commands are not an OS sandbox.

## Downloads

| Platform | Build artifact                                                                                                                      | Notes                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Windows  | [Unsigned desktop installer](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47627175329/artifacts/15977513659) | Extract the ZIP and use the included installer; Windows may show an untrusted-publisher warning |
| macOS    | [Desktop DMG](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47627175329/artifacts/15977389125)                | Not notarized/trusted-signed; test only on an appropriate Mac                                   |
| Linux    | [Desktop AppImage](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47627175329/artifacts/15977433882)           | Extract and grant execute permission before launching; system runtime requirements may apply    |
| Android  | [Debug APK](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47629734222/artifacts/15979670009)                  | Updated phone folders/assets/shell; debug-signed APK, not a production release                  |

The artifacts above expire **December 20, 2026** according to GitHub's retention metadata. For newer builds or expired links, open the workflows below and select a successful run. These are not permanent release URLs.

## Verification evidence

- [Desktop installer jobs — all three OS jobs passed](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47627175329), source commit `1b331b8`.
- [Workspace checks and Android SDK build/lint — passed](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47629734222), source commit `d36fdc8`.
- [Android 15 emulator instrumentation — all three native tests passed](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47626928696), source commit `605574d`. Covers file boundaries, Keystore encryption, and ZIP traversal rejection with project preservation. Real physical-device validation is still required.

A repeat emulator job in the newer desktop-artifact run `47627175329` did **not** reach tests: Maven Central returned HTTP 429 (dependency-download rate limiting). That makes the overall combined workflow red even though all three desktop packaging jobs succeeded and uploaded artifacts. The earlier native test pass above remains the recorded result; it is not a claim that the newer emulator attempt passed.

Local verification also passed: 19 Node tests, 5 browser workflows against the production build, 4 Python tests for the actual Termux runner, formatting, frontend build/Android asset staging, and a clean production dependency audit. Moderate development-only packaging-tool advisories remain documented in the release checklist.

The sandbox could read artifact metadata but could not download the binary ZIP from GitHub’s artifact storage host because of network restrictions. Use the GitHub links above in your browser; this document does not claim the binaries were locally launched or inspected.

## Before using real projects

1. Keep a backup and start with a disposable project.
2. Select an API provider or another supported connection; no model or unlimited free inference is bundled.
3. Keep keys session-only unless you want the explicitly enabled encrypted vault.
4. Review every proposed file change. External CLI/shell/MCP paths have different permissions.
5. On Android, export projects regularly; uninstalling deletes app-private storage. Termux is optional and must be installed/configured separately for commands.
6. Do not treat an unsigned/debug artifact as a finished, security-reviewed release. See RELEASE-CHECKLIST.md for outstanding platform and operational tests.

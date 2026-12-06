# Forge 0.2 development builds

These are **real GitHub Actions artifacts**, not placeholder download buttons. They are development builds, not production-signed or store-published releases. You may need to sign in to GitHub to download the artifact ZIP, then extract it.

## Downloads

| Platform | Build artifact                                                                                                                      | Notes                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Windows  | [Unsigned desktop installer](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47625905440/artifacts/15977642031) | Extract the ZIP and use the included installer; Windows may show an untrusted-publisher warning |
| macOS    | [Desktop DMG](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47625905440/artifacts/15977850783)                | Not notarized/trusted-signed; test only on an appropriate Mac                                   |
| Linux    | [Desktop AppImage](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47625905440/artifacts/15977876246)           | Extract and grant execute permission before launching; system runtime requirements may apply    |
| Android  | [Debug APK](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47626072728/artifacts/15977254367)                  | Development-signed/debuggable APK, not a Play Store or production release                       |

The artifacts above expire **December 20, 2026** according to GitHub's retention metadata. For newer builds or expired links, open the workflows below and select a successful run. These are not permanent release URLs.

## Verification evidence

- [Desktop installer build — all three OS jobs passed](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47625905440), source commit `6678d3e`.
- [Workspace checks and Android SDK build/lint — passed](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47626072728), source commit `3e15216`.
- [Android emulator verification attempt](https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47626235704) — check the run for its final status. Real physical-device validation is still required.

Local verification also passed: 19 Node tests, 5 browser workflows against the production build, 4 Python tests for the actual Termux runner, formatting, frontend build/Android asset staging, and a clean production dependency audit. Moderate development-only packaging-tool advisories remain documented in the release checklist.

## Before using real projects

1. Keep a backup and start with a disposable project.
2. Select an API provider or another supported connection; no model or unlimited free inference is bundled.
3. Keep keys session-only unless you want the explicitly enabled encrypted vault.
4. Review every proposed file change. External CLI/shell/MCP paths have different permissions.
5. On Android, export projects regularly; uninstalling deletes app-private storage. Termux is optional and must be installed/configured separately for commands.
6. Do not treat an unsigned/debug artifact as a finished, security-reviewed release. See RELEASE-CHECKLIST.md for outstanding platform and operational tests.

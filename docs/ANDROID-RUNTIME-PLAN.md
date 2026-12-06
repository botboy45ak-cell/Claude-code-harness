# Android harness: implemented boundary and remaining runtime work

The requirement is an independent on-phone development environment, not a Termux companion and not simply a WebView pointed at a desktop.

## Implemented in the new Android source

- On-device API agent, filesystem, approval queue, history and checkpoints.
- Android folder-picker grant, private filesystem working copy and explicit conflict-checked sync back to the selected folder. Not direct/live mounting.
- Arbitrary-extension and binary-preserving imports/exports; UTF-8 editor and read-only asset metadata. No document rendering suite.
- In-app Android system shell execution; bounded snapshot, logs and reviewed text diffs. Termux is an optional alternative only.

## Not implemented: full language/build environment

The system shell is not a substitute for Node/npm, Python/pip, Git or a full Linux userspace. A useful next milestone should ship and test real runtime binaries, not add buttons that pretend those tools exist.

A production architecture should:

1. Build Android-compatible, ABI-specific runtime libraries/launchers (start with arm64-v8a, plus x86_64 for emulator testing), with reproducible source pins, dependency checksums and license notices.
2. Package executable code as part of signed APK/native-library installation, or a compatible signed feature package. Modern Android's execution policies make extracting arbitrary downloaded Linux executables into writable app data an unreliable/unsupported installation strategy. Do not work around this by secretly lowering the target SDK or asking for root/all-files access.
3. Provide runtime discovery, version reporting, environment management, dependency caches and clear per-project limits. Downloaded scripts/packages also require a trust model; native npm/pip extensions need Android ABI compatibility.
4. Use a deliberately isolated execution worker and a file/network broker before promising that untrusted model-generated commands cannot access API credentials or unrelated private state. A different current directory is not a sandbox.
5. Add a real terminal/PTY layer, streaming process output, reliable cancellation/process supervision, foreground lifecycle recovery and local web-preview port handling.
6. Validate Git clone/fetch/commit, npm install/test/build and Python virtual environments/tests on real phones, including low storage/RAM, network interruption, rotation and force-stop. Test permission grants and sync against different document providers.
7. Document what cannot run: arbitrary desktop binaries, Docker/kernel features, and unrestricted background daemons do not become available merely by bundling a userspace runtime.

A full emulated Linux machine or PRoot-based userspace would be a separate, substantially larger product choice, not a checkbox on the current shell runner. This document is a plan, not evidence those runtimes have shipped.

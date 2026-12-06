#!/usr/bin/env bash
# Hosted GitHub Linux runners already provide the Android SDK. Avoid reinstalling
# command-line tools over that SDK; report bounded diagnostics as check annotations.
set -uo pipefail
LOG="${RUNNER_TEMP:-/tmp}/forge-android-build.log"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
MANAGER="$SDK/cmdline-tools/latest/bin/sdkmanager"
if [[ ! -x "$MANAGER" ]]; then
  MANAGER="$(command -v sdkmanager || true)"
fi
if [[ -z "$MANAGER" ]]; then
  echo '::error::Android SDK command-line tools are missing from this runner.'
  exit 1
fi
set +e
{
  "$MANAGER" 'platforms;android-35' 'build-tools;35.0.0' &&
  gradle --console plain -p android assembleDebug lintDebug assembleDebugAndroidTest
} 2>&1 | tee "$LOG"
RESULT=${PIPESTATUS[0]}
set -e
if [[ "$RESULT" -ne 0 ]]; then
  python3 - "$LOG" <<'PY'
import pathlib
import sys
text = '\n'.join(pathlib.Path(sys.argv[1]).read_text(errors='replace').splitlines()[-65:])
text = text.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
print('::error title=Android SDK build failed::' + text)
PY
fi
exit "$RESULT"

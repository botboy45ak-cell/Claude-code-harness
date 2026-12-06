#!/usr/bin/env bash
set -uo pipefail
LOG="${RUNNER_TEMP:-/tmp}/forge-device-tests.log"
set +e
gradle --console plain -p android connectedDebugAndroidTest 2>&1 | tee "$LOG"
RESULT=${PIPESTATUS[0]}
set -e
if [[ "$RESULT" -ne 0 ]]; then
  python3 - "$LOG" <<'PY'
import pathlib
import sys
import xml.etree.ElementTree as ET
text = '\n'.join(pathlib.Path(sys.argv[1]).read_text(errors='replace').splitlines()[-65:])
for file in pathlib.Path('android/app/build/outputs/androidTest-results').rglob('*.xml'):
    try:
        tree = ET.parse(file)
        for case in tree.findall('.//testcase'):
            for kind in ('failure', 'error'):
                error = case.find(kind)
                if error is not None:
                    text += '\n' + case.get('name', 'test') + ': ' + error.get('message', '') + '\n' + (error.text or '')
    except (OSError, ET.ParseError):
        pass
text = text[-24000:].replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
print('::error title=Android device verification failed::' + text)
PY
fi
exit "$RESULT"

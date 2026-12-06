"""Invoked only after the user approves a Termux command. Never receives API keys."""
import base64
import json
import os
from pathlib import Path
import subprocess
import signal
import tempfile
import sys
import uuid


def execute(snapshot, command, home=None):
    root = Path(home or Path.home()) / '.forge-mobile' / str(uuid.uuid4())
    root.mkdir(parents=True, exist_ok=False)
    for name, content in snapshot.items():
        target = (root / name).resolve()
        if not target.is_relative_to(root.resolve()):
            raise ValueError('Snapshot path escaped the project')
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding='utf-8')
    result = {'directory': str(root), 'files': [], 'note': 'Disposable Termux snapshot. Deletions and binary changes are not imported.'}
    try:
        with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
            run = subprocess.Popen(command, cwd=root, shell=True, stdout=stdout, stderr=stderr, start_new_session=True)
            try:
                code = run.wait(timeout=120)
            except subprocess.TimeoutExpired:
                os.killpg(run.pid, signal.SIGKILL)
                run.wait()
                code = 124
            stdout.seek(0, os.SEEK_END)
            stdout.seek(max(0, stdout.tell() - 20000))
            stderr.seek(0, os.SEEK_END)
            stderr.seek(max(0, stderr.tell() - 10000))
            result.update(stdout=stdout.read().decode('utf-8', errors='replace'), stderr=stderr.read().decode('utf-8', errors='replace'), exitCode=code)
    except subprocess.TimeoutExpired:
        result.update(stdout='', stderr='Command exceeded 120 seconds. Inspect Termux for surviving subprocesses.', exitCode=124)
    except Exception as exc:
        result.update(stdout='', stderr=str(exc), exitCode=1)
    # Do not follow links or import credential files / dependency trees.
    excluded = {'.git', '.forge', '.ssh', '.aws', '.config', '.claude', '.codex', '.gemini', '.azure', '.gnupg', '.kube', 'node_modules', '.venv', 'dist', 'build', '.npmrc', '.netrc', '.pypirc', '.git-credentials', 'id_rsa', 'id_ed25519'}
    size = 0
    for parent, directories, names in os.walk(root, followlinks=False):
        directories[:] = [name for name in directories if name not in excluded and not (Path(parent) / name).is_symlink()]
        for name in names:
            file = Path(parent) / name
            if file.is_symlink() or name in excluded or name == '.env' or name.startswith('.env.') or name.endswith(('.pem', '.key')):
                continue
            try:
                if file.stat().st_size > 524288:
                    continue
                content = file.read_text(encoding='utf-8')
                if '\x00' in content:
                    continue
                relative = str(file.relative_to(root))
                if snapshot.get(relative) == content:
                    continue
                item = {'path': relative, 'content': content}
                size += len(json.dumps(item).encode('utf-8'))
                if size > 160000:
                    result['note'] += ' Changed-file import was truncated at 160 KB.'
                    return result
                result['files'].append(item)
            except (OSError, UnicodeError):
                pass
    return result


if __name__ == '__main__':
    snapshot = json.loads(base64.b64decode(sys.argv[1]))
    print(json.dumps(execute(snapshot, sys.argv[2])))

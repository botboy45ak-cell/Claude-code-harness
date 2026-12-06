"""Host-side tests for the exact snapshot runner bundled in the Android APK."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

source = Path(__file__).resolve().parents[1] / 'android/app/src/main/assets/termux-runner.py'
spec = importlib.util.spec_from_file_location('forge_termux', source)
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class TermuxRunnerTests(unittest.TestCase):
    def test_changed_text_is_returned_without_touching_original_snapshot(self):
        with tempfile.TemporaryDirectory() as home:
            snapshot = {'hello.txt': 'before'}
            result = runner.execute(snapshot, "printf after > hello.txt; printf created > new.txt", home)
            self.assertEqual(result['exitCode'], 0)
            self.assertEqual({f['path']: f['content'] for f in result['files']}, {'hello.txt': 'after', 'new.txt': 'created'})
            self.assertEqual(snapshot['hello.txt'], 'before')

    def test_credential_files_binary_and_symlinks_are_not_imported(self):
        with tempfile.TemporaryDirectory() as home:
            result = runner.execute({}, "printf key > .env; printf key > id_rsa; printf '\\0' > binary; ln -s /etc/passwd link; mkdir -p node_modules; printf x > node_modules/test", home)
            self.assertEqual(result['files'], [])

    def test_parent_path_in_snapshot_is_rejected(self):
        with tempfile.TemporaryDirectory() as home:
            with self.assertRaises(ValueError):
                runner.execute({'../escape': 'no'}, 'true', home)

    def test_nonzero_exit_is_preserved(self):
        with tempfile.TemporaryDirectory() as home:
            result = runner.execute({}, 'echo failed >&2; exit 7', home)
            self.assertEqual(result['exitCode'], 7)
            self.assertIn('failed', result['stderr'])


if __name__ == '__main__':
    unittest.main()

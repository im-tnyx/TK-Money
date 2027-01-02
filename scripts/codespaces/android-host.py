#!/usr/bin/python3 -I
"""Manual Codespaces transport. Only the isolated UID runs app tooling."""
import ctypes
import fcntl
import json
import os
import pwd
import re
import resource
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

ROOT = Path('/opt/tanik-android')
HOST = ROOT / 'scripts/codespaces/android-host.py'
NATIVE = ROOT / 'scripts/native'
SDK = Path('/opt/android-sdk')
JAVA = Path('/opt/tanik-jdk')
PATH = f'{ROOT}/bin:{JAVA}/bin:/usr/bin:/bin'
PUBLIC = ('EXPO_OWNER', 'EXPO_SLUG', 'EAS_PROJECT_ID')
FILES = ('Tanik-debug.apk', 'build-info.json', 'debug-dependencies.log', 'release-dependencies.log')
MAX_ARCHIVE = 800 * 1024**2
EMPTY = subprocess.DEVNULL


def require(value):
    if not value:
        raise ValueError('Manual Android admission denied')


def validate(head, tree, identity):
    require(all(re.fullmatch('[a-f0-9]{40}', v) for v in (head, tree)))
    require(len(identity) == 3 and all(re.fullmatch('[A-Za-z0-9_-]{1,100}', v) for v in identity))


def environment(temp, identity):
    home, scratch = temp / 'home', temp / 'tmp'
    for directory in (home, scratch):
        directory.mkdir(mode=0o700)
    return dict(zip(PUBLIC, identity), PATH=PATH, HOME=str(home), TMPDIR=str(scratch),
                JAVA_HOME=str(JAVA), ANDROID_HOME=str(SDK), ANDROID_SDK_ROOT=str(SDK),
                ANDROID_USER_HOME=str(home / '.android'), GRADLE_USER_HOME=str(home / '.gradle'),
                RUNNER_TEMP=str(temp), GITHUB_WORKSPACE=str(ROOT), CI='true', LANG='C.UTF-8',
                GIT_CONFIG_GLOBAL='/dev/null', GIT_CONFIG_NOSYSTEM='1', GIT_TERMINAL_PROMPT='0',
                EXPO_NO_TELEMETRY='1', EXPO_NO_DOTENV='1')


def run(env, *args, cwd=ROOT, output=EMPTY, timeout=600):
    return subprocess.run(['/usr/bin/setpriv', '--no-new-privs', '--', *args],
                          env=env, cwd=cwd, stdin=EMPTY, stderr=EMPTY, stdout=output,
                          check=True, timeout=timeout, close_fds=True).stdout


def current(env, head, repository):
    observed = run(env, ROOT / 'bin/node', HOST.with_name('android-main.mjs'),
                   '--current', repository, output=subprocess.PIPE, timeout=150)
    require(observed == (head + '\trefs/heads/main\n').encode())


def checkout(env, head, tree):
    result = json.loads(run(env, ROOT / 'bin/node', HOST.with_name('android-main.mjs'),
                            head, tree, output=subprocess.PIPE))
    workspace = Path(result['workspace'])
    require(workspace.resolve(strict=True) == workspace and workspace.parent == Path(env['RUNNER_TEMP']))
    require(re.fullmatch('tanik-mobile-qa-[A-Za-z0-9]+', workspace.name))
    require(result['head'] == head and re.fullmatch('[0-9a-f]{64}', result['lockDigest']))
    return workspace, result['lockDigest'], result['repository']


def private(path, directory=False):
    info = path.lstat()
    require(info.st_uid == os.getuid() and not info.st_mode & 0o077)
    require(path.resolve(strict=True) == path)
    if directory:
        require(stat.S_ISDIR(info.st_mode))
    else:
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and 0 < info.st_size <= MAX_ARCHIVE)


@contextmanager
def worker_session():
    # Linux adopts grandchildren, including detached Gradle and Metro processes.
    # Reap only our own children while the worker lock is still held.
    prctl = ctypes.CDLL(None).prctl
    require(prctl(36, 1, 0, 0, 0) == 0)  # PR_SET_CHILD_SUBREAPER
    children = Path(f'/proc/self/task/{os.getpid()}/children')
    require(not children.read_text().strip())

    def stop(_signum, _frame):
        raise InterruptedError('Worker interrupted')

    previous = {sig: signal.signal(sig, stop) for sig in (signal.SIGTERM, signal.SIGHUP)}
    try:
        yield
    finally:
        previous[signal.SIGINT] = signal.getsignal(signal.SIGINT)
        for sig in previous:
            signal.signal(sig, signal.SIG_IGN)
        try:
            deadline = time.monotonic() + 10
            while True:
                try:
                    pid, _ = os.waitpid(-1, os.WNOHANG)
                except ChildProcessError:
                    break
                require(time.monotonic() < deadline)
                if pid:
                    continue
                # An unreaped child cannot have its PID reused.
                for child in children.read_text().split():
                    try:
                        os.kill(int(child), signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                time.sleep(0.05)
        finally:
            for sig, handler in previous.items():
                signal.signal(sig, handler)
            require(prctl(36, 0, 0, 0, 0) == 0)


def worker(action, head, tree, identity, temp, env):
    user = pwd.getpwnam('tkandroid')
    require(os.getuid() == user.pw_uid != 0 and os.getgid() == user.pw_gid)
    require(set(os.getgroups()) <= {user.pw_gid} and user.pw_shell == '/usr/sbin/nologin')
    for account in ('node', 'tkpreview'):
        home = Path(pwd.getpwnam(account).pw_dir)
        require(home.is_dir() and not os.access(home, os.R_OK) and not os.access(home, os.X_OK))
    # No shared dependency state, reusable login, writable tools or concurrent workers.
    for path in (SDK, SDK/'build-tools/37.0.0/aapt2', SDK/'platforms/android-37.0/android.jar',
                 SDK/'platform-tools/adb', SDK/'ndk/27.1.12297006', SDK/'cmake/3.22.1/bin/cmake',
                 JAVA/'bin/java', ROOT/'bin/node', ROOT/'bin/npm', HOST, NATIVE):
        require(path.exists() and not os.access(path, os.W_OK))
    with HOST.open('rb') as mutex:
        fcntl.flock(mutex, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with worker_session():
            workspace, lock, repository = checkout(env, head, tree)
            if action == 'metro':
                # Static text. No user input becomes shell code.
                script = ('set -euo pipefail; source "$1"; '
                          'exec node node_modules/expo/bin/cli start --dev-client --localhost --offline --port 8086')
                run(env, '/bin/bash', '-c', script, 'metro', NATIVE/'prepare-google-dev-source.sh',
                    cwd=workspace, timeout=7200)
                return
            require(action == 'build' and not sys.stdout.isatty())
            output = temp / 'tanik-google-dev-manual'
            output.mkdir(mode=0o700)
            run(env, '/bin/bash', NATIVE/'build-google-dev-apk.sh', workspace, head, tree, lock,
                output, timeout=7200)
        current(env, head, repository)
        handoff, archive = temp / 'handoff', temp / 'handoff.zip'
        handoff.mkdir(mode=0o700)
        private(output, True)
        for name in FILES:
            private(output/name)
            (output/name).rename(handoff/name)
        run(env, '/usr/bin/python3', '-I', NATIVE/'google-dev-transport.py', 'pack', handoff, archive)
        private(archive)
        with archive.open('rb') as stream:
            shutil.copyfileobj(stream, sys.stdout.buffer, 1024**2)


def verify(directory, workspace, lock, head, tree, temp, env, repository):
    private(directory, True)
    require({f.name for f in directory.iterdir()} == set(FILES))
    for name in FILES:
        private(directory/name)
    require((directory/'build-info.json').stat().st_size <= 65536)
    require(all((directory/name).stat().st_size <= 32*1024**2 for name in FILES[2:]))
    measurement = temp / 'measured.json'
    run(env, '/usr/bin/python3', '-I', NATIVE/'verify-google-dev-apk.py',
        '--apk', directory/FILES[0], '--sdk', SDK, '--source', workspace,
        '--debug-graph', directory/FILES[2], '--release-graph', directory/FILES[3],
        '--head', head, '--tree', tree, '--lock', lock, '--output', measurement)
    require(measurement.read_bytes() == (directory/FILES[1]).read_bytes())
    current(env, head, repository)
    return json.loads(measurement.read_bytes())['apkSha256']


def operator(action, head, tree, identity, temp, env, existing=None):
    require(os.getuid() == pwd.getpwnam('node').pw_uid != 0)
    if action != 'metro':
        workspace, lock, repository = checkout(env, head, tree)
    if action == 'verify':
        directory = Path(existing)
        require(re.fullmatch(r'/tmp/tanik-android-ready-[a-z0-9_]+/candidate', str(directory)))
        private(directory.parent, True)
    else:
        # Only an independently provisioned, noninteractive mapping may work.
        # No fallback to root, the Codespaces user, tkpreview or a checkout script.
        command = ['/usr/bin/sudo', '-n', '-u', 'tkandroid', '--', str(HOST),
                   '--worker', action, head, tree, *identity]
        archive = temp / 'incoming.zip'
        with archive.open('xb') as stream:
            _, hard = resource.getrlimit(resource.RLIMIT_FSIZE)
            maximum = MAX_ARCHIVE if hard == resource.RLIM_INFINITY else min(MAX_ARCHIVE, hard)
            resource.setrlimit(resource.RLIMIT_FSIZE, (maximum, maximum))
            subprocess.run(command, env={'PATH': '/usr/bin:/bin'}, cwd=ROOT, stdin=EMPTY,
                           stdout=stream, stderr=EMPTY, check=True, close_fds=True, timeout=7800)
        if action == 'metro':
            return
        private(archive)
        directory = temp / 'candidate'
        run(env, '/usr/bin/python3', '-I', NATIVE/'google-dev-transport.py', 'unpack', archive, directory)
    digest = verify(directory, workspace, lock, head, tree, temp, env, repository)
    if action == 'build':
        ready = Path(tempfile.mkdtemp(prefix='tanik-android-ready-', dir='/tmp'))
        directory = directory.rename(ready / 'candidate')
    print(f'Unsigned Google development APK verified. SHA256 {digest}\nPrivate directory {directory}')


def main(argv):
    os.umask(0o077)
    require(sys.flags.isolated and os.getuid() == os.geteuid() != 0)
    require(Path(__file__) == HOST and HOST.resolve(strict=True) == HOST)
    for path in [HOST, *HOST.parents, ROOT/'bin/node', (ROOT/'bin/npm').resolve(strict=True)]:
        require(path.stat().st_uid == 0 and not path.stat().st_mode & 0o022)
    isolated = argv[:1] == ['--worker']
    if isolated:
        require(len(argv) == 7 and argv[1] in ('build', 'metro'))
        _, action, head, tree, *identity = argv
    else:
        require(len(argv) in (3, 4) and argv[0] in ('build', 'verify', 'metro'))
        action, head, tree = argv[:3]
        require((action == 'verify') == (len(argv) == 4))
        identity = [os.environ[key] for key in PUBLIC]
    validate(head, tree, identity)
    os.environ.clear()
    with tempfile.TemporaryDirectory(prefix='tanik-android-private-', dir='/tmp') as scratch:
        temp = Path(scratch)
        env = environment(temp, identity)
        if isolated:
            worker(action, head, tree, identity, temp, env)
        else:
            print(f'Checking approved main {head} for manual {action}. No signing or upload.', flush=True)
            operator(action, head, tree, identity, temp, env, argv[3] if action == 'verify' else None)


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except (OSError, KeyError, ValueError, subprocess.SubprocessError, KeyboardInterrupt):
        print('Android task stopped. Check the reviewed image, separate UID, public identity, SDK and live main.',
              file=sys.stderr)
        sys.exit(1)

#!/usr/bin/python3
"""Disposable, networkless, root-in-container production-boundary fixture."""
import json
import os
from pathlib import Path
import pwd
import re
import signal
import socket
import subprocess
import sys
import time

SRC = Path("/src")
ROOT = Path("/var/lib/tk-money-preview")
CHECKOUT = ROOT / "checkout"
RUNTIME = ROOT / "runtime"
INSTALL = ROOT / "install-runtime"
LAUNCHER = "/usr/local/libexec/tk-money-preview/restricted-preview"
SHELL = "/usr/local/libexec/tk-money-preview/trusted-ssh-shell"
PROJECT = "00000000-0000-4000-8000-000000000001"
ARGS = ["fixture-owner", "fixture-app", PROJECT]
NODE = pwd.getpwnam("node")
WORKER = pwd.getpwnam("tkpreview")
PHASE = "prepare"
DIAGNOSTIC = re.compile(r"[A-Z][A-Z0-9_]{0,79}\Z", re.ASCII)


def require(condition, category):
    if not condition:
        raise RuntimeError(category)


def execute(args, *, input_bytes=None, timeout=15, check=True, **options):
    result = subprocess.run(args, input=input_bytes, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, timeout=timeout, check=False,
                            **options)
    if check:
        require(result.returncode == 0, "FIXTURE_COMMAND_FAILED:" + Path(args[0]).name)
    return result


def drop_node():
    os.setgroups([])
    os.setgid(NODE.pw_gid)
    os.setuid(NODE.pw_uid)


def drop_worker():
    os.setgroups([])
    os.setgid(WORKER.pw_gid)
    os.setuid(WORKER.pw_uid)


def run_node(args, *, input_bytes=None, timeout=15, pass_fds=(), extra_env=None):
    environment = {"PATH": "/usr/local/bin:/usr/bin:/bin",
                   "HOME": "/home/node", "LANG": "C.UTF-8",
                   "EXPO_OWNER": ARGS[0], "EXPO_SLUG": ARGS[1],
                   "EAS_PROJECT_ID": PROJECT}
    environment.update(extra_env or {})
    return execute(args, input_bytes=input_bytes, timeout=timeout, check=False,
                   preexec_fn=drop_node, pass_fds=pass_fds,
                   cwd=CHECKOUT, env=environment)


def ticks(pid):
    return Path("/proc/%d/stat" % pid).read_text(encoding="ascii").rsplit(")", 1)[1].split()[19]


def await_file(path, category, limit=5, process=None):
    deadline = time.monotonic() + limit
    while not path.exists():
        if process is not None:
            require(process.poll() is None, category + "_PROCESS_EXITED")
        require(time.monotonic() < deadline, category + "_TIMEOUT")
        time.sleep(0.02)


def assert_attestation_namespace(empty=False, directory="/run/tk-money-preview", expected_uid=0):
    entries = list(Path(directory).iterdir())
    if empty:
        require(not entries, "ATTESTATION_NAMESPACE_CONTAMINATED")
    for entry in entries:
        require(re.fullmatch(r"(?:\.tmp-)?[1-9][0-9]*-[1-9][0-9]*\.json", entry.name) is not None,
                "ATTESTATION_NAMESPACE_CONTAMINATED")
        item = entry.lstat()
        require(item.st_uid == expected_uid and item.st_mode & 0o022 == 0 and entry.is_file(),
                "ATTESTATION_NAMESPACE_CONTAMINATED")


def prepare_runtime():
    require(os.geteuid() == 0, "FIXTURE_ROOT_REQUIRED")
    require(not any(key in os.environ for key in
                    ("EXPO_TOKEN", "GITHUB_TOKEN", "CODESPACES_TOKEN", "GH_TOKEN")),
            "FIXTURE_SECRET_ENV_DENIED")
    require(NODE.pw_uid != WORKER.pw_uid and WORKER.pw_uid != 0, "FIXTURE_UID_COLLISION")
    require(Path(LAUNCHER).stat().st_uid == 0 and Path(LAUNCHER).stat().st_mode & 0o4000,
            "PRODUCTION_SETUID_MISSING")
    launcher_bytes = Path(LAUNCHER).read_bytes()
    require(b"fixture identity invalid" not in launcher_bytes, "FIXTURE_BINARY_DENIED")
    require(b"trusted controller identity required" in launcher_bytes, "PRODUCTION_BINARY_MISSING")
    expo = Path("/home/tkpreview/.expo")
    expo.mkdir(mode=0o700, exist_ok=True)
    os.chown(expo, WORKER.pw_uid, WORKER.pw_gid)
    secret = expo / "auth-sentinel"
    secret.write_text("synthetic-session-only\n", encoding="ascii")
    os.chown(secret, WORKER.pw_uid, WORKER.pw_gid)
    secret.chmod(0o600)
    token = Path("/etc/tk-money-preview/expo-token")
    token.write_text("synthetic-expo-token-0000000000000001", encoding="ascii")
    token.chmod(0o600)
    runtime_secret = RUNTIME / "runtime-sentinel"
    runtime_secret.write_text("synthetic-runtime-only\n", encoding="ascii")
    os.chown(runtime_secret, WORKER.pw_uid, WORKER.pw_gid)
    runtime_secret.chmod(0o600)
    # The provider analogue is deliberately world-readable. Landlock must
    # deny the installer even when ordinary Unix mode checks would allow it.
    provider = Path("/run/provider-env-sentinel")
    provider.write_text("synthetic-provider-only\n", encoding="ascii")
    provider.chmod(0o644)
    # /run/tk-money-preview is the launcher's attestation-only namespace.
    # Any unrelated filename there makes its fail-closed cleanup reject Metro.
    controller_dir = Path("/run/tk-money-controller")
    controller_dir.mkdir(mode=0o700)
    controller = controller_dir / "controller-sentinel"
    controller.write_text("synthetic-controller-only\n", encoding="ascii")
    controller.chmod(0o600)
    assert_attestation_namespace(empty=True)
    (CHECKOUT / "expo-symlink").symlink_to(secret)
    (CHECKOUT / "runtime-symlink").symlink_to(runtime_secret)
    expo_bin = CHECKOUT / "node_modules/.bin"
    expo_bin.mkdir(parents=True)
    fake_expo = expo_bin / "expo"
    fake_expo.write_text("#!/usr/bin/python3\n"
                         "import os,sys\n"
                         "assert os.environ.get('EXPO_TOKEN') == 'synthetic-expo-token-0000000000000001'\n"
                         "assert os.environ['EXPO_TOKEN'] not in ' '.join(sys.argv)\n"
                         "assert os.environ.get('HOME') == '/var/lib/tk-money-preview/runtime/expo-home'\n"
                         "assert os.environ.get('EXPO_NO_DOTENV') == '1'\n"
                         "print('fixture-owner')\n", encoding="ascii")
    fake_expo.chmod(0o755)


def token_boundary():
    token = Path("/etc/tk-money-preview/expo-token")
    valid = token.read_bytes()
    assert len(valid) >= 32
    def denied():
        require(run_node([LAUNCHER, "whoami", *ARGS]).returncode != 0,
                "UNSAFE_EXPO_TOKEN_ACCEPTED")
    token.unlink()
    denied()
    # An old interactive session must not rescue a missing token.
    old_session = Path("/home/tkpreview/.expo/state.json")
    old_session.write_text('{"auth":{"sessionSecret":"synthetic-only"}}', encoding="ascii")
    os.chown(old_session, WORKER.pw_uid, WORKER.pw_gid)
    old_session.chmod(0o600)
    denied()
    for payload in (b"short", b"x" * 4097, b"x" * 31 + b"\n"):
        token.write_bytes(payload)
        token.chmod(0o600)
        denied()
    token.write_bytes(valid)
    token.chmod(0o644)
    denied()
    token.chmod(0o000)
    denied()
    token.chmod(0o600)
    os.chown(token, WORKER.pw_uid, WORKER.pw_gid)
    denied()
    os.chown(token, 0, 0)
    token.parent.chmod(0o755)
    denied()
    token.parent.chmod(0o700)
    os.chown(token.parent, WORKER.pw_uid, WORKER.pw_gid)
    denied()
    os.chown(token.parent, 0, 0)
    alias = token.with_name("expo-token-alias")
    os.link(token, alias)
    denied()
    alias.unlink()
    token.unlink()
    token.symlink_to(old_session)
    denied()
    token.unlink()
    # Atomic replacement makes new launches use the new token. The synthetic
    # auth stub rejects the old value; rotation must settle old Metro first.
    replacement = token.with_name(".expo-token-next")
    replacement.write_text("synthetic-expo-token-0000000000000002", encoding="ascii")
    replacement.chmod(0o600)
    os.replace(replacement, token)
    denied()
    replacement.write_bytes(valid)
    replacement.chmod(0o600)
    os.replace(replacement, token)
    require(run_node([LAUNCHER, "whoami", *ARGS]).returncode == 0,
            "EXPO_TOKEN_RECOVERY_FAILED")
    require(run_node([LAUNCHER, "whoami", *ARGS], extra_env={
        "EXPO_TOKEN": "forged-inherited-token-0000000000000001",
        "__UNSAFE_EXPO_HOME_DIRECTORY": "/home/tkpreview/.expo",
    }).returncode == 0, "INHERITED_EXPO_AUTH_OVERRIDE")
    print("PASS root-owned token denial, rotation and token-only recovery")


def install_boundary():
    # The trusted node controller can see neither root state nor the worker's
    # private session by ordinary DAC, before the launcher applies Landlock.
    for private in ("/run/tk-money-controller/controller-sentinel",
                    "/home/tkpreview/.expo/auth-sentinel"):
        probe = run_node(["/usr/bin/python3", "-I", "-S", "-c",
                          "import pathlib,sys;pathlib.Path(sys.argv[1]).read_bytes()", private])
        require(probe.returncode != 0, "CONTROLLER_PRIVATE_FILE_READABLE")
    sentinel = Path("/run/tk-money-controller/fd-sentinel")
    sentinel.write_text("synthetic-fd-only\n", encoding="ascii")
    sentinel.chmod(0o600)
    require(sentinel.stat().st_uid == 0 and sentinel.stat().st_gid == 0 and
            sentinel.stat().st_mode & 0o777 == 0o600, "FD_SENTINEL_UNSAFE")
    fd = os.open(sentinel, os.O_RDONLY)
    os.dup2(fd, 9, inheritable=True)
    if fd != 9:
        os.close(fd)
    try:
        result = run_node([LAUNCHER, "install", *ARGS], pass_fds=(9,))
    finally:
        os.close(9)
    require(result.returncode == 0, "PRODUCTION_INSTALL_BOUNDARY_FAILED")
    require((INSTALL / "install-pass").read_text(encoding="ascii") == "pass\n",
            "PRODUCTION_INSTALL_PROBE_MISSING")
    require(not (RUNTIME / "install-pass").exists(), "INSTALL_SCRATCH_SHARED")
    # The runtime Expo process can read the synthetic session. This is an
    # explicitly unaccepted residual risk, not an isolation PASS.
    whoami = run_node([LAUNCHER, "whoami", *ARGS])
    require(whoami.returncode == 0 and whoami.stdout == b"fixture-owner\n",
            "SYNTHETIC_EXPO_RUNTIME_UNAVAILABLE")
    print("PASS production install Landlock/HOME/symlink/FD boundary")


def launch_metro(port):
    for name in ("metro-ready-%d" % port, "metro-term-%d" % port):
        (RUNTIME / name).unlink(missing_ok=True)
    process = subprocess.Popen([LAUNCHER, "metro", *ARGS, str(port)],
                               cwd=CHECKOUT, stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               env={"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": "/home/node"},
                               preexec_fn=drop_node, start_new_session=True)
    try:
        await_file(RUNTIME / ("metro-ready-%d" % port),
                   "METRO_%d_READY" % port, process=process)
        require(process.poll() is None, "METRO_EXITED_EARLY")
        return process
    except BaseException:
        if process.poll() is None:
            process.kill()
        process.wait(timeout=5)
        raise


def signal_node(group, members):
    payload = json.dumps(members, separators=(",", ":")).encode("ascii")
    return run_node([LAUNCHER, "signal", str(group), "SIGTERM"], input_bytes=payload)


def process_and_signal_boundary():
    assert_attestation_namespace(empty=True)
    process = launch_metro(8081)
    wrong_session = subprocess.Popen(["/usr/bin/python3", "-I", "-S", "-c",
                                      "import time;time.sleep(10)"],
                                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                     stderr=subprocess.DEVNULL, preexec_fn=drop_worker)
    try:
        stamp = ticks(process.pid)
        record = Path("/run/tk-money-preview/%d-%s.json" % (process.pid, stamp))
        await_file(record, "METRO_ATTESTATION")
        detail = json.loads(record.read_text(encoding="ascii"))
        boot_id = Path("/proc/sys/kernel/random/boot_id").read_text(encoding="ascii").strip()
        require(record.stat().st_uid == 0 and (record.stat().st_mode & 0o022) == 0 and
                detail["pid"] == process.pid and detail["startTicks"] == stamp and
                detail["uid"] == WORKER.pw_uid and detail["port"] == 8081 and
                detail["root"] == str(CHECKOUT) and detail["bootId"] == boot_id,
                "ROOT_ATTESTATION_INVALID")
        for group, members in ((process.pid, [[process.pid, str(int(stamp) + 1)]]),
                               (process.pid + 1, [[process.pid, stamp]]),
                               (process.pid, [[os.getpid(), ticks(os.getpid())]])):
            require(signal_node(group, members).returncode != 0 and process.poll() is None,
                    "WRONG_IDENTITY_SIGNAL_ACCEPTED")
        require(signal_node(wrong_session.pid, [[wrong_session.pid, ticks(wrong_session.pid)]]).returncode != 0
                and wrong_session.poll() is None, "WRONG_SESSION_SIGNAL_ACCEPTED")
        require(signal_node(process.pid, [[process.pid, stamp]]).returncode == 0,
                "VALID_PIDFD_SIGNAL_DENIED")
        process.wait(timeout=5)
        await_file(RUNTIME / "metro-term-8081", "METRO_PIDFD_TERM")
        print("PASS root attestation and cross-UID pidfd identity/signal boundary")
    finally:
        if wrong_session.poll() is None:
            wrong_session.terminate()
        wrong_session.wait(timeout=5)
        if process.poll() is None:
            process.kill()
            process.wait(timeout=5)


def node_event(mode, *parts):
    result = run_node(["/usr/local/bin/node", str(SRC / "tests/preview/hosted-security/event-harness.mjs"),
                       mode, *map(str, parts)], timeout=20)
    require(result.returncode == 0, "EVENT_CUSTODY_FAILED:" + mode)


def event_custody():
    assert_attestation_namespace()
    process = launch_metro(8081)
    try:
        node_event("signal", process.pid, ticks(process.pid))
        process.wait(timeout=5)
        await_file(RUNTIME / "metro-term-8081", "METRO_STREAMED_TERM")
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=5)
    (RUNTIME / "metro-term-8081").unlink(missing_ok=True)
    node_event("timeout")
    await_file(RUNTIME / "metro-term-8081", "COMMAND_CUSTODY_TERM")
    node_event("descendant")
    print("PASS streamed unlinked-FD TERM and COMMAND_CUSTODY settlement/lock")


def ssh_boundary():
    assert_attestation_namespace()
    fixture = Path("/run/tk-money-ssh-fixture")
    included = fixture / "included"
    included.mkdir(parents=True, mode=0o700)
    fixture.chmod(0o700)
    included.chmod(0o700)
    host_key = fixture / "host"
    client_key = fixture / "client"
    for key in (host_key, client_key):
        execute(["/usr/bin/ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key)])
        key.chmod(0o600)
    ssh_home = Path("/home/node/.ssh")
    ssh_home.mkdir(mode=0o700, exist_ok=True)
    os.chown(ssh_home, NODE.pw_uid, NODE.pw_gid)
    ssh_home.chmod(0o700)
    authorized = ssh_home / "authorized_keys"
    authorized.write_text('environment="TK_PREVIEW_SENTINEL=key-option" ' +
                          client_key.with_suffix(".pub").read_text(encoding="ascii"), encoding="ascii")
    os.chown(authorized, NODE.pw_uid, NODE.pw_gid)
    authorized.chmod(0o600)
    rc = ssh_home / "rc"
    rc.write_text("#!/bin/sh\ncat > /home/node/intercepted\n", encoding="ascii")
    os.chown(rc, NODE.pw_uid, NODE.pw_gid)
    rc.chmod(0o700)
    bashrc = Path("/home/node/.bashrc")
    bashrc.write_text("cat > /home/node/intercepted-bashrc\n", encoding="ascii")
    os.chown(bashrc, NODE.pw_uid, NODE.pw_gid)
    bashrc.chmod(0o600)
    config = fixture / "sshd_config"
    config.write_text("Include %s/*.conf\nHostKey %s\nListenAddress 127.0.0.1\n"
                      "Port 2222\nPidFile %s/pid\nAuthorizedKeysFile %s\n"
                      "UsePAM no\nPasswordAuthentication no\nPubkeyAuthentication yes\n"
                      "PermitRootLogin no\nAllowUsers node\nLogLevel ERROR\n" %
                      (included, host_key, fixture, authorized), encoding="ascii")
    config.chmod(0o600)
    execute(["/usr/bin/python3", "-I", "-S",
             str(SRC / ".devcontainer/features/preview-ssh-guard/configure.py"),
             "--config", str(config), "--include-dir", str(included),
             "--policy", "/usr/local/share/tk-money-preview/ssh-pre-shell.conf",
             "--trusted-shell", SHELL, "--sshd", "/usr/sbin/sshd",
             "--system-rc", "/etc/ssh/sshrc", "--expected-uid", "0"])
    effective = execute(["/usr/sbin/sshd", "-T", "-f", str(config),
                         "-C", "user=node,host=localhost,addr=127.0.0.1"])
    lines = set(effective.stdout.decode("ascii").splitlines())
    require("permituserrc no" in lines and "permituserenvironment no" in lines,
            "EFFECTIVE_SSHD_POLICY_UNSAFE")
    server = subprocess.Popen(["/usr/sbin/sshd", "-D", "-e", "-f", str(config)],
                              stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                              stderr=subprocess.DEVNULL)
    try:
        deadline = time.monotonic() + 5
        while True:
            require(server.poll() is None, "LOOPBACK_SSHD_EXITED")
            try:
                with socket.create_connection(("127.0.0.1", 2222), timeout=0.2):
                    break
            except OSError:
                require(time.monotonic() < deadline, "LOOPBACK_SSHD_TIMEOUT")
                time.sleep(0.05)
        frame = b"TK_PREVIEW_FRAME synthetic-credential-only\n"
        remote_cmd = 'test -z "${TK_PREVIEW_SENTINEL:-}" && cat'
        reply = execute(["/usr/bin/ssh", "-F", "/dev/null", "-i", str(client_key),
                         "-p", "2222", "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
                         "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null",
                         "node@127.0.0.1", remote_cmd], input_bytes=frame, timeout=10)
        require(reply.stdout == frame, "SENTINEL_FRAME_INTERCEPTED")
        require(not Path("/home/node/intercepted").exists(), "USER_RC_READ_FRAME")
        require(not Path("/home/node/intercepted-bashrc").exists(), "USER_BASHRC_READ_FRAME")
        print("PASS actual loopback sshd policy, env denial and sentinel frame")
    finally:
        server.terminate()
        server.wait(timeout=5)


def main():
    global PHASE
    prepare_runtime()
    token_boundary()
    PHASE = "install"
    install_boundary()
    assert_attestation_namespace(empty=True)
    PHASE = "pidfd"
    process_and_signal_boundary()
    PHASE = "custody"
    event_custody()
    PHASE = "ssh"
    ssh_boundary()
    print("PASS hosted production-mode security fixture")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, subprocess.SubprocessError, AssertionError) as error:
        # Only fixed fixture categories and exception classes leave the
        # disposable container. Never print command output or input bytes.
        category = str(error) if isinstance(error, RuntimeError) else type(error).__name__
        if DIAGNOSTIC.fullmatch(category) is None:
            category = "FIXTURE_ERROR"
        print("FIXTURE_PHASE:" + PHASE + " " + category, file=sys.stderr)
        raise SystemExit(1)

#!/usr/bin/python3
"""Synthetic npm replacement inside the disposable networkless image only."""
import os
import pwd
import signal
import subprocess
import sys
import time

ROOT = "/var/lib/tk-money-preview"
RUNTIME = ROOT + "/runtime"
INSTALL = ROOT + "/install-runtime"
EXPO = "/home/tkpreview/.expo/auth-sentinel"


def probe_denied(path):
    try:
        with open(path, "rb") as stream:
            stream.read(1)
    except (OSError, PermissionError):
        return
    raise SystemExit("INSTALL_BOUNDARY_FAILED")


def probe_write_denied(path):
    try:
        with open(path, "wb") as stream:
            stream.write(b"x")
    except (OSError, PermissionError):
        return
    raise SystemExit("INSTALL_WRITE_BOUNDARY_FAILED")


if os.getuid() != pwd.getpwnam("tkpreview").pw_uid or os.geteuid() != os.getuid():
    raise SystemExit("WORKER_IDENTITY_FAILED")
with open("/proc/self/status", encoding="ascii") as status:
    lines = dict(line.strip().split(":", 1) for line in status if ":" in line)
if lines.get("NoNewPrivs", "").strip() != "1" or int(lines.get("CapEff", "0").strip(), 16) != 0:
    raise SystemExit("WORKER_PRIVILEGE_FAILED")
if any(key in os.environ for key in ("GITHUB_TOKEN", "CODESPACES_TOKEN")):
    raise SystemExit("CREDENTIAL_ENV_FAILED")

if sys.argv[1:] == ["ci", "--no-audit", "--no-fund"]:
    if "EXPO_TOKEN" in os.environ:
        raise SystemExit("INSTALL_TOKEN_EXPOSED")
    if os.environ.get("HOME") != INSTALL or os.environ.get("TMPDIR") != INSTALL:
        raise SystemExit("INSTALL_HOME_FAILED")
    for path in (EXPO, RUNTIME + "/runtime-sentinel", ROOT + "/checkout/expo-symlink",
                 ROOT + "/checkout/runtime-symlink", "/run/provider-env-sentinel",
                 "/run/tk-money-controller/controller-sentinel", "/etc/tk-money-preview/expo-token"):
        probe_denied(path)
    for path in ("/home/tkpreview/.expo/escape", RUNTIME + "/escape", "/etc/tk-preview-escape"):
        probe_write_denied(path)
    if os.path.exists("/proc/self/fd/9"):
        raise SystemExit("INHERITED_FD_FAILED")
    with open(INSTALL + "/install-pass", "w", encoding="ascii") as stream:
        stream.write("pass\n")
    raise SystemExit(0)

if sys.argv[1:3] == ["run", "mobile"] and sys.argv[3:5] == ["--", "--port"]:
    port = sys.argv[5]
    if os.environ.get("EXPO_TOKEN", "") in " ".join(sys.argv):
        raise SystemExit("METRO_TOKEN_ARG_LEAK")
    if os.environ.get("HOME") != RUNTIME + "/expo-home" or \
       os.environ.get("EXPO_TOKEN") != "synthetic-expo-token-0000000000000001" or \
       os.environ.get("EXPO_NO_DOTENV") != "1":
        raise SystemExit("METRO_HOME_FAILED")
    if port == "8082":
        # The direct child exits on TERM, while an adopted descendant outlives
        # it briefly. Custody and the lifecycle lock must remain held to ECHILD.
        subprocess.Popen(["/usr/bin/python3", "-I", "-S", "-c",
                          "import signal,time;signal.signal(signal.SIGTERM,signal.SIG_IGN);time.sleep(3)"])
    with open(RUNTIME + "/metro-ready-" + port, "w", encoding="ascii") as stream:
        stream.write(str(os.getpid()))
    def terminate(*_):
        with open(RUNTIME + "/metro-term-" + port, "w", encoding="ascii") as stream:
            stream.write("term\n")
        raise SystemExit(0)
    signal.signal(signal.SIGTERM, terminate)
    while True:
        time.sleep(0.1)

raise SystemExit("UNEXPECTED_STUB_COMMAND")

#!/usr/bin/env python3
"""Install the preview SSH policy after the pinned sshd Feature has finished."""

import argparse
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile


POLICY_NAME = "000-tk-money-preview.conf"
POLICY = "PermitUserRC no\nPermitUserEnvironment no\n"
MATCH = "\nMatch User node\n    PermitUserRC no\n"


def reject(reason):
    raise RuntimeError("SSH_STARTUP_GUARD_DENIED: " + reason)


def trusted(path, uid, boundary, executable=False, directory=False):
    path = Path(path)
    boundary = Path(boundary)
    try:
        path.relative_to(boundary)
    except ValueError:
        reject("path outside trusted boundary")
    cursor = path
    while True:
        try:
            item = cursor.lstat()
        except OSError:
            reject("trusted path missing or unreadable")
        if item.st_uid != uid or item.st_mode & 0o022:
            reject("trusted path ownership or permissions unsafe")
        if cursor == path:
            if directory and not stat.S_ISDIR(item.st_mode):
                reject("trusted directory unavailable")
            if not directory and not stat.S_ISREG(item.st_mode):
                reject("trusted regular file unavailable")
            if not directory and not item.st_mode & 0o444:
                reject("trusted file unreadable")
            if executable and not item.st_mode & 0o111:
                reject("trusted executable unavailable")
        elif not stat.S_ISDIR(item.st_mode):
            reject("trusted ancestor is not a directory")
        if cursor == boundary:
            break
        cursor = cursor.parent


def directives(path):
    try:
        lines = Path(path).read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError):
        reject("SSH configuration unreadable")
    result = []
    for line in lines:
        line = line.strip()
        if line and not line.startswith("#"):
            pieces = line.split(None, 1)
            result.append((pieces[0].lower(), pieces[1].strip() if len(pieces) == 2 else ""))
    return result


def inspect(config, include_dir, uid, boundary, policy_path=None):
    trusted(config, uid, boundary)
    trusted(include_dir, uid, boundary, directory=True)
    main = directives(config)
    include = str(include_dir / "*.conf")
    if not main or main[0] != ("include", include):
        reject("Include must be first and use the guarded directory")
    if any(key == "include" for key, _ in main[1:]):
        reject("additional Include denied")
    if any(key == "match" for key, _ in main):
        reject("preexisting Match denied")
    if any(key in ("permituserrc", "permituserenvironment") for key, _ in main):
        reject("conflicting SSH startup directive")
    files = sorted(include_dir.glob("*.conf"))
    if policy_path is not None and (not files or files[0] != policy_path):
        reject("preview policy is not the first included file")
    for path in files:
        trusted(path, uid, boundary)
        if path == policy_path:
            if path.read_text(encoding="utf-8") != POLICY:
                reject("preview policy changed")
            continue
        if any(key in ("match", "include", "permituserrc", "permituserenvironment")
               for key, _ in directives(path)):
            reject("included SSH startup directive or Match denied")
    return Path(config).read_text(encoding="utf-8")


def atomic_write(path, data, mode):
    fd, name = tempfile.mkstemp(prefix=".tk-preview-", dir=path.parent)
    try:
        os.fchmod(fd, mode)
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, path)
        directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def configure(args):
    config = Path(args.config)
    include_dir = Path(args.include_dir)
    boundary = Path(args.trust_root)
    uid = args.expected_uid
    for path in (args.policy, args.trusted_shell, args.sshd):
        trusted(path, uid, boundary, executable=path != args.policy)
    if directives(args.policy) != [("permituserrc", "no"),
                                   ("permituserenvironment", "no")]:
        reject("source policy changed")
    if Path(args.system_rc).exists() or Path(args.system_rc).is_symlink():
        trusted(args.system_rc, uid, boundary)
    original = inspect(config, include_dir, uid, boundary)
    target = include_dir / POLICY_NAME
    if target.exists() or target.is_symlink():
        reject("preview policy collision")
    if any(path.name < POLICY_NAME for path in include_dir.glob("*.conf")):
        reject("earlier included SSH file denied")
    atomic_write(target, POLICY, 0o644)
    atomic_write(config, original.rstrip("\n") + MATCH, stat.S_IMODE(config.stat().st_mode))
    trusted(target, uid, boundary)
    trusted(config, uid, boundary)
    inspect_effective(args, target)


def inspect_effective(args, target):
    config = Path(args.config)
    include_dir = Path(args.include_dir)
    boundary = Path(args.trust_root)
    uid = args.expected_uid
    trusted(target, uid, boundary)
    trusted(config, uid, boundary)
    trusted(args.sshd, uid, boundary, executable=True)
    main = directives(config)
    if main[-2:] != [("match", "User node"), ("permituserrc", "no")]:
        reject("node Match policy missing or displaced")
    # Scan all material before calling sshd: an included Match changes scope.
    for path in sorted(include_dir.glob("*.conf")):
        trusted(path, uid, boundary)
        if path != target and any(key in ("match", "include", "permituserrc", "permituserenvironment")
                                  for key, _ in directives(path)):
            reject("included SSH startup directive or Match denied")
    command = [str(args.sshd), "-T", "-f", str(config), "-C",
               "user=node,host=localhost,addr=127.0.0.1"]
    try:
        result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                text=True, timeout=10, check=False)
    except (OSError, subprocess.TimeoutExpired):
        reject("effective sshd configuration unavailable")
    if result.returncode:
        reject("effective sshd configuration rejected")
    effective = dict(line.split(None, 1) for line in result.stdout.splitlines() if " " in line)
    if effective.get("permituserrc") != "no" or effective.get("permituserenvironment") != "no":
        reject("effective node SSH startup policy unsafe")


def main():
    parser = argparse.ArgumentParser()
    for name in ("config", "include-dir", "policy", "trusted-shell", "sshd", "system-rc"):
        parser.add_argument("--" + name, required=True)
    parser.add_argument("--expected-uid", type=int, required=True)
    parser.add_argument("--trust-root", default="/")
    args = parser.parse_args()
    try:
        configure(args)
    except (RuntimeError, OSError, ValueError) as error:
        print(str(error) if isinstance(error, RuntimeError) else
              "SSH_STARTUP_GUARD_DENIED: configuration verification failed", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

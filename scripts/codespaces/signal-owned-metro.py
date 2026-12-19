"""Root-owned PIDFD sender for the already verified restricted Metro group.

The caller supplies only a process group, SIGTERM/SIGKILL and bounded PID/tick
tuples. All handles are opened and checked before the first signal is sent.
No selected PR module, shell profile, token or credential file is read.
"""
import json
import os
import pwd
import signal
import sys


def deny():
    raise SystemExit(3)


def positive(value):
    if not isinstance(value, str) or not value.isascii() or not value.isdecimal():
        deny()
    number = int(value)
    if number < 1 or number > 2_147_483_647:
        deny()
    return number


def start_ticks(value):
    if not isinstance(value, str) or not value.isascii() or not value.isdecimal():
        deny()
    if len(value) > 1 and value[0] == "0":
        deny()
    number = int(value)
    if number < 1 or number > 18_446_744_073_709_551_615:
        deny()
    return number


def actual_uid(pid):
    with open(f"/proc/{pid}/status", encoding="ascii") as stream:
        for line in stream:
            if line.startswith("Uid:"):
                values = line.split()[1:]
                if len(values) != 4 or len(set(values)) != 1:
                    deny()
                return int(values[0])
    deny()


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in ("SIGTERM", "SIGKILL"):
        deny()
    group = positive(sys.argv[1])
    worker_uid = pwd.getpwnam("tkpreview").pw_uid
    raw = sys.stdin.buffer.read(65_537)
    if not raw or len(raw) > 65_536:
        deny()
    try:
        members = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        deny()
    if not isinstance(members, list) or not 1 <= len(members) <= 512:
        deny()
    handles = []
    seen = set()
    try:
        for member in members:
            if not isinstance(member, list) or len(member) != 2:
                deny()
            pid, ticks = member
            if type(pid) is not int or not 1 < pid <= 2_147_483_647 or pid in seen:
                deny()
            seen.add(pid)
            expected_ticks = start_ticks(ticks)
            try:
                handle = os.pidfd_open(pid)
            except ProcessLookupError:
                continue  # The previously verified member already exited.
            path = f"/proc/{pid}"
            try:
                if actual_uid(pid) != worker_uid:
                    deny()
                with open(path + "/stat", encoding="ascii") as stat:
                    fields = stat.read().rsplit(")", 1)[1].split()
            except FileNotFoundError:
                os.close(handle)
                continue
            if (len(fields) <= 19 or int(fields[2]) != group or
                    int(fields[3]) != group or int(fields[19]) != expected_ticks):
                deny()
            handles.append(handle)
        for handle in handles:
            try:
                signal.pidfd_send_signal(handle, getattr(signal, sys.argv[2]))
            except ProcessLookupError:
                pass
    except (OSError, IndexError, ValueError):
        deny()
    finally:
        for handle in handles:
            os.close(handle)


if __name__ == "__main__":
    main()

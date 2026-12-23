#!/bin/sh
set -eu
test "$(id -u)" = 0
python3 "$(dirname "$0")/configure.py" \
  --config /etc/ssh/sshd_config \
  --include-dir /etc/ssh/sshd_config.d \
  --policy /usr/local/share/tk-money-preview/ssh-pre-shell.conf \
  --trusted-shell /usr/local/libexec/tk-money-preview/trusted-ssh-shell \
  --sshd /usr/sbin/sshd \
  --system-rc /etc/ssh/sshrc \
  --expected-uid 0

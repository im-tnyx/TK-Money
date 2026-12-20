FROM node:24-bookworm-slim

# This image is built on an ephemeral GitHub-hosted VM, without credentials.
# Runtime has no network, privileged flag, host mounts or Docker socket.
RUN apt-get update && apt-get install -y --no-install-recommends \
      gcc libc6-dev openssh-server openssh-client python3 procps util-linux \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY . /src
RUN install -d -o root -g root -m 0755 /usr/local/libexec/tk-money-preview \
    && cc -O2 -Wall -Wextra -Werror -fstack-protector-strong -D_FORTIFY_SOURCE=3 \
      -fPIE -pie -Wl,-z,relro,-z,now \
      -o /usr/local/libexec/tk-money-preview/restricted-preview \
      scripts/codespaces/restricted-preview.c \
    && cc -O2 -Wall -Wextra -Werror -fstack-protector-strong -D_FORTIFY_SOURCE=3 \
      -fPIE -pie -Wl,-z,relro,-z,now \
      -o /usr/local/libexec/tk-money-preview/trusted-ssh-shell \
      scripts/codespaces/trusted-ssh-shell.c \
    && install -o root -g root -m 0755 scripts/codespaces/signal-owned-metro.py \
      /usr/local/libexec/tk-money-preview/signal-owned-metro.py \
    && install -d -o root -g root -m 0755 /usr/local/share/tk-money-preview \
    && install -o root -g root -m 0644 .devcontainer/ssh-pre-shell.conf \
      /usr/local/share/tk-money-preview/ssh-pre-shell.conf \
    && chown root:root /usr/local/libexec/tk-money-preview/* \
    && chmod 4755 /usr/local/libexec/tk-money-preview/restricted-preview \
    && chmod 0755 /usr/local/libexec/tk-money-preview/trusted-ssh-shell \
    && chown node:node /home/node && chmod 0755 /home/node \
    && usermod --shell /usr/local/libexec/tk-money-preview/trusted-ssh-shell \
      --password '$6$synthetic$not-a-real-password-hash' node \
    && useradd --system --user-group --create-home --home-dir /home/tkpreview \
      --shell /usr/sbin/nologin tkpreview \
    && install -d -o root -g root -m 0711 /var/lib/tk-money-preview \
    && install -d -o node -g tkpreview -m 3770 /var/lib/tk-money-preview/checkout \
    && chmod 3770 /var/lib/tk-money-preview/checkout \
    && install -d -o tkpreview -g tkpreview -m 0711 /var/lib/tk-money-preview/runtime \
    && install -d -o tkpreview -g tkpreview -m 0700 /var/lib/tk-money-preview/install-runtime \
    && install -d -o tkpreview -g tkpreview -m 0700 /var/lib/tk-money-preview/runtime/expo-project \
    && install -d -o tkpreview -g tkpreview -m 0700 /var/lib/tk-money-preview/runtime/expo-home \
    && install -d -o root -g root -m 0700 /etc/tk-money-preview \
    && install -d -o root -g root -m 0755 /run/sshd /run/tk-money-preview \
    && chmod 0700 /home/tkpreview \
    && rm -f /usr/local/bin/npm \
    && install -o root -g root -m 0755 tests/preview/hosted-security/npm-stub.py /usr/local/bin/npm
CMD ["/usr/bin/python3", "-I", "-S", "/src/tests/preview/hosted-security/driver.py"]

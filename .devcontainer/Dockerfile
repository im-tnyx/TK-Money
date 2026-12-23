FROM mcr.microsoft.com/devcontainers/javascript-node:24-bookworm

# Codespaces can create LFS hooks even for a repository with no LFS files.
# Install the matching tool from Debian before the workspace lifecycle starts.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git-lfs gcc python3 \
    && git lfs version \
    && rm -rf /var/lib/apt/lists/*

# Build trusted entrypoints into the image before any selected PR is admitted.
COPY scripts/codespaces/trusted-ssh-shell.c /tmp/tk-preview-build/trusted-ssh-shell.c
COPY scripts/codespaces/restricted-preview.c /tmp/tk-preview-build/restricted-preview.c
COPY scripts/codespaces/signal-owned-metro.py /tmp/tk-preview-build/signal-owned-metro.py
COPY .devcontainer/ssh-pre-shell.conf /tmp/tk-preview-build/ssh-pre-shell.conf
RUN useradd --system --user-group --create-home --home-dir /home/tkpreview \
      --shell /usr/sbin/nologin tkpreview \
    && install -d -o root -g root -m 0755 /usr/local/libexec/tk-money-preview \
    && cc -O2 -Wall -Wextra -Werror -fstack-protector-strong -D_FORTIFY_SOURCE=3 \
      -fPIE -pie -Wl,-z,relro,-z,now \
      -o /usr/local/libexec/tk-money-preview/trusted-ssh-shell \
      /tmp/tk-preview-build/trusted-ssh-shell.c \
    && cc -O2 -Wall -Wextra -Werror -fstack-protector-strong -D_FORTIFY_SOURCE=3 \
      -fPIE -pie -Wl,-z,relro,-z,now \
      -o /usr/local/libexec/tk-money-preview/restricted-preview \
      /tmp/tk-preview-build/restricted-preview.c \
    && chown root:root /usr/local/libexec/tk-money-preview/* \
    && chmod 0755 /usr/local/libexec/tk-money-preview/trusted-ssh-shell \
    && chmod 4755 /usr/local/libexec/tk-money-preview/restricted-preview \
    && install -d -o root -g root -m 0755 /usr/local/share/tk-money-preview \
    && install -o root -g root -m 0644 /tmp/tk-preview-build/ssh-pre-shell.conf \
      /usr/local/share/tk-money-preview/ssh-pre-shell.conf \
    && install -o root -g root -m 0755 /tmp/tk-preview-build/signal-owned-metro.py \
      /usr/local/libexec/tk-money-preview/signal-owned-metro.py \
    && usermod --shell /usr/local/libexec/tk-money-preview/trusted-ssh-shell node \
    && printf '%s\n' /usr/local/libexec/tk-money-preview/trusted-ssh-shell >> /etc/shells \
    && rm -f /etc/sudoers.d/node \
    && install -d -o root -g root -m 0711 /var/lib/tk-money-preview \
    && install -d -o root -g root -m 0755 /run/tk-money-preview \
    && install -d -o node -g tkpreview -m 3770 /var/lib/tk-money-preview/checkout \
    && chmod 3770 /var/lib/tk-money-preview/checkout \
    && install -d -o tkpreview -g tkpreview -m 0711 /var/lib/tk-money-preview/runtime \
    && install -d -o tkpreview -g tkpreview -m 0700 /var/lib/tk-money-preview/install-runtime \
    && install -d -o tkpreview -g tkpreview -m 0700 /var/lib/tk-money-preview/runtime/expo-project \
    && install -d -o tkpreview -g tkpreview -m 0700 /var/lib/tk-money-preview/runtime/expo-home \
    && install -d -o root -g root -m 0700 /etc/tk-money-preview \
    && chmod 0700 /home/tkpreview \
    && rm -rf /tmp/tk-preview-build

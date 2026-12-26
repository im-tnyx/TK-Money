FROM eclipse-temurin:21.0.9_10-jdk@sha256:e8d57b6c5c73d93212a4384f588309b44bc75fd15b38f78e6a6db1b350dc4ef3 AS pinned-jdk
FROM mcr.microsoft.com/devcontainers/javascript-node:24-bookworm@sha256:3c8ce4987c62687416c86d803e2bef2a193ed25b370ed4378992c3b154dd65d5

ARG TARGETARCH
COPY --from=pinned-jdk /opt/java/openjdk /opt/tanik-jdk
ENV JAVA_HOME=/opt/tanik-jdk \
    ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    GRADLE_USER_HOME=/home/node/.gradle \
    NPM_CONFIG_CACHE=/home/node/.npm \
    PATH=/usr/local/bin:/opt/tanik-jdk/bin:/opt/android-sdk/cmdline-tools/latest/bin:${PATH}

# Codespaces can create LFS hooks even for a repository with no LFS files.
# Install the matching tool from Debian before the workspace lifecycle starts.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl git-lfs gcc python3 unzip xz-utils \
    && git lfs version \
    && rm -rf /var/lib/apt/lists/*

# Public vendor archives are pinned by SHA-256; SDK licenses are accepted manually.
RUN test "$TARGETARCH" = amd64 \
    && curl -fsSL https://nodejs.org/dist/v24.22.3/node-v24.22.3-linux-x64.tar.xz -o /tmp/tanik-node.tar.xz \
    && echo '4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb  /tmp/tanik-node.tar.xz' | sha256sum -c - \
    && tar -xJf /tmp/tanik-node.tar.xz -C /usr/local --strip-components=1 \
    && rm /tmp/tanik-node.tar.xz \
    && npm install --global npm@11.19.1 --no-audit --no-fund \
    && test "$(node -v)" = v24.22.3 \
    && test "$(npm -v)" = 11.19.1 \
    && test -x "$JAVA_HOME/bin/keytool"

RUN mkdir -p "$ANDROID_HOME/cmdline-tools" \
    && curl -fsSL https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip -o /tmp/tanik-android-tools.zip \
    && echo '7ec965280a073311c339e571cd5de778b9975026cfcbe79f2b1cdcb1e15317ee  /tmp/tanik-android-tools.zip' | sha256sum -c - \
    && unzip -q /tmp/tanik-android-tools.zip -d "$ANDROID_HOME/cmdline-tools" \
    && mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest" \
    && rm /tmp/tanik-android-tools.zip \
    && grep -Eq '^Pkg[.]Revision=19[.]0$' "$ANDROID_HOME/cmdline-tools/latest/source.properties" \
    && mkdir -p /home/node/.gradle /home/node/.npm \
    && chown -R node:node "$ANDROID_HOME" /home/node/.gradle /home/node/.npm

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

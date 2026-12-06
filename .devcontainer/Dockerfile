FROM mcr.microsoft.com/devcontainers/javascript-node:24-bookworm

# Codespaces can create LFS hooks even for a repository with no LFS files.
# Install the matching tool from Debian before the workspace lifecycle starts.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git-lfs \
    && git lfs version \
    && rm -rf /var/lib/apt/lists/*

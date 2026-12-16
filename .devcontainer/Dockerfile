FROM mcr.microsoft.com/devcontainers/java:1-21-bookworm
USER root
RUN rm -f /etc/apt/sources.list.d/yarn.list \
    && apt-get update && apt-get install -y --no-install-recommends \
    libgtk-3-0 libgbm1 libnotify4 libnss3 libnspr4 libxss1 libasound2 \
    libxtst6 xauth xvfb libatk1.0-0 libatk-bridge2.0-0 libcups2 \
    libxcomposite1 libxdamage1 libxrandr2 libxkbcommon0 \
    && rm -rf /var/lib/apt/lists/*
USER vscode

FROM --platform=linux/amd64 node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PLAYWRIGHT_BROWSERS_PATH=/opt/playwright \
    CUDA_VISIBLE_DEVICES="" \
    CJK_FONT_TTF=/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates git python3 python3-fonttools python3-brotli fonts-noto-cjk procps \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 \
    && rm -rf /var/lib/apt/lists/*

# Install immutable root-owned dependencies outside agent-writable workspace
WORKDIR /opt/deps
COPY app/package.json app/package-lock.json /opt/deps/
RUN npm ci --no-audit --no-fund && npx playwright install chromium \
    && chmod -R a-w /opt/deps/node_modules

WORKDIR /app
COPY app/ /app/
RUN ln -s /opt/deps/node_modules /app/node_modules \
    && mkdir -p /opt/runtime /app/.runtime /app/dist /app/captures \
    && cp /app/scripts/build.mjs /opt/runtime/build.mjs \
    && cp /app/package.json /opt/runtime/package.json \
    && cp /app/package-lock.json /opt/runtime/package-lock.json \
    && chmod 0444 /opt/runtime/build.mjs /opt/runtime/package.json /opt/runtime/package-lock.json \
    && npm run build \
    && useradd -m -s /bin/bash agent \
    && useradd -r -s /usr/sbin/nologin -d /nonexistent verifier_worker \
    && chown -R root:root /app \
    && chmod -R go-w /app \
    && chown -R agent:agent /app/src /app/dist /app/.runtime /app/captures \
    && chmod -R u+rwX /app/src /app/dist /app/.runtime /app/captures
USER agent

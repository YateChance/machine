FROM --platform=linux/amd64 mcr.microsoft.com/playwright:v1.65.1-noble@sha256:766137e2d9caad4744187e53cdc89320ba6f2eb57cff097374020944b44dd0a9
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    TZ=UTC npm_config_update_notifier=false npm_config_audit=false npm_config_fund=false
WORKDIR /opt/runtime
COPY app/package.json app/package-lock.json ./
RUN npm ci --ignore-scripts && ln -s /opt/runtime/node_modules /node_modules && \
    node -e "const fs=require('node:fs'); fs.accessSync(require('playwright').chromium.executablePath(), fs.constants.X_OK); require('sharp'); require('esbuild').transformSync('1')" && \
    useradd --create-home --shell /bin/bash agent
COPY app/scripts/build.mjs ./build.mjs
WORKDIR /app
COPY app/ /app/
ENV npm_config_offline=true
RUN npm run build && chown -R agent:agent /app/src /app/dist

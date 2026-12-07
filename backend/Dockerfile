FROM node:24-bookworm-slim AS npm-base
WORKDIR /app
RUN npm install --global npm@11.19.1 --ignore-scripts --no-audit --no-fund
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json

FROM npm-base AS api-build
RUN npm ci --workspace @familydent/backend --workspace @familydent/contracts \
    --include-workspace-root=false --ignore-scripts --no-audit --no-fund
COPY packages/contracts ./packages/contracts
COPY backend/tsconfig*.json ./backend/
COPY backend/src ./backend/src
RUN npm run build:backend

FROM npm-base AS api-dependencies
RUN npm ci --workspace @familydent/backend --workspace @familydent/contracts \
    --include-workspace-root=false --omit=dev --ignore-scripts --no-audit --no-fund \
    && mkdir -p backend/node_modules packages/contracts/node_modules

FROM debian:bookworm-slim AS api
# Install the current Bookworm security updates for the libraries in the runtime image.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates libatomic1 libstdc++6 \
        libpam-modules libpam-modules-bin libpam-runtime libpam0g libzstd1 zlib1g \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1000 node \
    && useradd --uid 1000 --gid node --shell /bin/bash --create-home node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 SERVE_FRONTEND=false
WORKDIR /app
COPY --from=api-build /usr/local/bin/node /usr/local/bin/docker-entrypoint.sh /usr/local/bin/
COPY --from=api-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=api-dependencies --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --from=api-dependencies --chown=node:node /app/packages/contracts/node_modules ./packages/contracts/node_modules
COPY --chown=node:node packages/contracts ./packages/contracts
COPY --from=api-build --chown=node:node /app/backend/dist ./backend/dist
COPY --from=api-build --chown=node:node /app/backend/package.json ./backend/package.json
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health/ready',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "backend/dist/index.js"]

FROM npm-base AS web-build
RUN npm ci --workspace @familydent/contracts --include-workspace-root \
    --ignore-scripts --no-audit --no-fund
COPY packages/contracts ./packages/contracts
COPY tsconfig.json vite.config.ts index.html ./
COPY scripts ./scripts
COPY src ./src
COPY public ./public
ARG VITE_MEDIA_BASE_URL=""
ARG VITE_MEDIA_LEGACY_ORIGINS=""
ARG VITE_SITE_URL=""
ARG VITE_SEO_INDEX="false"
ARG SEO_API_URL=""
ENV VITE_MEDIA_BASE_URL=$VITE_MEDIA_BASE_URL VITE_MEDIA_LEGACY_ORIGINS=$VITE_MEDIA_LEGACY_ORIGINS \
    VITE_SITE_URL=$VITE_SITE_URL VITE_SEO_INDEX=$VITE_SEO_INDEX SEO_API_URL=$SEO_API_URL
RUN npm run typecheck:web && npm run build:web

# Same-origin VPS deployment keeps serving the bundled website.
FROM api AS combined
ENV SERVE_FRONTEND=true FRONTEND_DIST=../frontend
COPY --from=web-build --chown=node:node /app/dist ./frontend

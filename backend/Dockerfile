FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json vite.config.ts index.html ./
COPY scripts ./scripts
COPY src ./src
COPY public ./public
COPY backend ./backend
ARG VITE_MEDIA_BASE_URL=""
ARG VITE_MEDIA_LEGACY_ORIGINS=""
ARG VITE_SITE_URL=""
ARG VITE_SEO_INDEX="false"
ARG SEO_API_URL=""
ENV VITE_MEDIA_BASE_URL=$VITE_MEDIA_BASE_URL VITE_MEDIA_LEGACY_ORIGINS=$VITE_MEDIA_LEGACY_ORIGINS \
    VITE_SITE_URL=$VITE_SITE_URL VITE_SEO_INDEX=$VITE_SEO_INDEX SEO_API_URL=$SEO_API_URL
RUN npm run build

FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
RUN mkdir -p backend/node_modules

FROM debian:bookworm-slim AS runtime
# Install the current Bookworm security updates for the libraries in the runtime image.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates libatomic1 libstdc++6 \
        libpam-modules libpam-modules-bin libpam-runtime libpam0g libzstd1 zlib1g \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1000 node \
    && useradd --uid 1000 --gid node --shell /bin/bash --create-home node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 SERVE_FRONTEND=true FRONTEND_DIST=../frontend
WORKDIR /app
COPY --from=build /usr/local/bin/node /usr/local/bin/docker-entrypoint.sh /usr/local/bin/
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=dependencies --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
COPY --from=build --chown=node:node /app/backend/package.json ./backend/package.json
COPY --from=build --chown=node:node /app/dist ./frontend
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8787/api/health/ready',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "backend/dist/index.js"]

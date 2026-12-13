FROM node:26.15.0-trixie-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS build
WORKDIR /workspace
ENV ASTRO_TELEMETRY_DISABLED=1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/backend/package.json packages/backend/
COPY packages/frontend/package.json packages/frontend/
COPY packages/common/package.json packages/common/
COPY tooling/package.json tooling/
RUN npm install -g --ignore-scripts --no-audit --no-fund "$(node -p 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json ./
COPY packages/ packages/
RUN --network=none pnpm build:frontend && pnpm build:backend

FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:98f3e55809fbef854a14bbcfc7a83e70906ff818643b60ff1c997a1c9ff49ac9
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 STATIC_DIR=/app/frontend ENTRYPACT_MIGRATIONS=/app/backend/drizzle
COPY --from=build --chmod=a=rX /workspace/dist/ /app/
WORKDIR /app
USER 65532:65532
EXPOSE 3000
ENTRYPOINT ["/nodejs/bin/node", "--permission", "--allow-net", "--allow-fs-read=/app", "--allow-fs-read=/etc/entrypact"]
CMD ["/app/backend/server.mjs"]

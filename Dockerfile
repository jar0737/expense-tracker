# Production image: docker build -t expenses-tracker .
# All configuration comes from the environment at run time (see README, "Betrieb").

FROM node:26-bookworm-slim AS build
WORKDIR /app
# Node 25 and later ship without corepack; the version is the one in package.json.
RUN npm install -g pnpm@12.18.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
# Prisma reads DATABASE_URL while generating the client; nothing connects during the build.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm install --frozen-lockfile
COPY . .
# The routes check the environment when Next collects them. The local example values are only
# placeholders for that step; pages that use them render per request, so none are baked in.
# `pnpm build` fetches the Satoshi font first (its license forbids committing it).
RUN cp .env.example .env && pnpm build && rm .env

FROM node:26-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Started directly, so the runtime image needs no package manager.
CMD ["node_modules/.bin/next", "start"]

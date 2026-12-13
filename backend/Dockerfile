# build: every dependency plus the source and the compiled dist/.
# The dev service runs this stage with ./backend bind-mounted over /app, and the
# production migration container runs `npm run migrate` from it (sequelize-cli and tsx are dev dependencies).
FROM node:25 AS build

WORKDIR /app

# AWS's CA bundle, so the Postgres client can verify RDS's TLS certificate (DB_SSL_CA_PATH).
ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/rds/global-bundle.pem

COPY package*.json ./

RUN npm ci

COPY . .

RUN npm run build

EXPOSE 4001

CMD ["npm", "run", "dev"]


# prune: production dependencies only, installed on the same Debian release as the runtime image,
# so native modules (bcrypt) keep working when copied across.
FROM build AS prune

RUN npm prune --omit=dev


# production: compiled code and production dependencies, run as the non-root `node` user.
FROM node:25-slim AS production

ENV NODE_ENV=production

WORKDIR /app

# package.json holds "type": "commonjs", which Node needs to load dist/.
COPY --from=prune /app/package.json ./
COPY --from=prune /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /etc/ssl/rds/global-bundle.pem /etc/ssl/rds/global-bundle.pem

USER node

EXPOSE 4001

# Node directly instead of `npm start`, so SIGTERM reaches app.ts's graceful shutdown.
CMD ["node", "--import", "./dist/src/infra/observability/tracing.js", "dist/app.js"]

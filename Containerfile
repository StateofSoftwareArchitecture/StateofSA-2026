FROM node:22-bookworm-slim AS dependencies

WORKDIR /app

RUN corepack enable \
    && corepack prepare pnpm@11.18.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS builder

COPY . .
RUN pnpm build

FROM node:22-bookworm-slim AS runtime

WORKDIR /app

RUN corepack enable \
    && corepack prepare pnpm@11.18.0 --activate

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4175 \
    EMAIL_PROVIDER="" \
    RESEND_API_KEY="" \
    EMAIL_FROM="State of Software Architecture <no-reply@example.com>"

COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=builder /app/build ./build
COPY --from=builder /app/scripts ./scripts
COPY package.json ./

EXPOSE 4175

CMD ["node", "build"]

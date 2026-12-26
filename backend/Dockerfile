
# Stage 1: Builder
FROM node:26-alpine AS builder

WORKDIR /app

# Update Alpine packages
RUN apk update && apk upgrade --no-cache

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy application source
COPY . .

# Remove development dependencies
RUN npm prune --omit=dev


# Stage 2: Production
FROM node:26-alpine AS production

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

# Update Alpine packages
RUN apk update && apk upgrade --no-cache

# Copy application
COPY --from=builder --chown=node:node /app /app

# Remove npm and npx from production image
RUN rm -rf /usr/local/lib/node_modules/npm \
    /usr/local/bin/npm \
    /usr/local/bin/npx

USER node

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Start application directly using Node.js
CMD ["node", "src/server.js"]

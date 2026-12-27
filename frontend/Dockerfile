# Stage 1: Build React application
FROM node:26-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy application source
COPY . .

# React API URL
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}

# Build React application
RUN npm run build


# Stage 2: Production Nginx image
FROM nginx/nginx-unprivileged:1-alpine3.24 AS production

WORKDIR /usr/share/nginx/html

# Update Alpine security packages
USER root
RUN apk update && apk upgrade --no-cache

# Copy Nginx configuration with root ownership
COPY --chown=0:0 nginx.conf /etc/nginx/conf.d/default.conf

# Copy React build output with root ownership
COPY --from=builder --chown=0:0 /app/dist /usr/share/nginx/html

# Make static application files read-only
RUN chmod -R a-w /usr/share/nginx/html

# Run as non-root user
USER 101

EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1

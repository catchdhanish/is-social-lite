# Multi-stage Dockerfile for Instagram Story Generator
# Base image: node:20-alpine

# ================================
# Stage 1: Builder
# ================================
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci

# Copy source code and configuration
COPY tsconfig.json ./
COPY src/ ./src/
COPY public/ ./public/
COPY scripts/ ./scripts/

# Build TypeScript to JavaScript
RUN npm run build

# ================================
# Stage 2: Runtime
# ================================
FROM node:20-alpine AS runtime

# Set production environment
ENV NODE_ENV=production

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies only
# Note: Keep tsx as it's needed for running db:init script
RUN npm ci --omit=dev && npm install tsx

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Copy frontend assets
COPY --from=builder /app/public ./public

# Copy database initialization scripts
COPY --from=builder /app/scripts ./scripts

# Create data directory for SQLite database
RUN mkdir -p /app/data && \
    chown -R node:node /app/data

# Use non-root user for security
USER node

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD node --eval "import('http').then(h => h.get('http://localhost:3000/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1)))"

# Start the application with database initialization
# Run db:init before starting the server to ensure database is ready
CMD ["sh", "-c", "npm run db:init && node dist/server.js"]

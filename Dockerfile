# Use official Node.js image
FROM node:20-alpine

# Install system dependencies for Playwright
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    freetype-dev \
    harfbuzz \
    ca-certificates \
    ttf-freefont

# Set Playwright environment variables
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Set working directory
WORKDIR /app

ENV NODE_ENV=development
ENV NODE_OPTIONS="--max-old-space-size=4096"

# Copy package.json and package-lock.json
COPY package*.json ./
RUN npm ci
RUN npx playwright install chromium
COPY . .
RUN npm run build

EXPOSE 3000

# Fix the npm command
RUN echo '#!/bin/sh' > start.sh && \
    echo 'echo "=== CONTAINER START: $(date) ==="' >> start.sh && \
    echo 'echo "Memory: $(free -h | grep Mem)"' >> start.sh && \
    echo 'echo "=== ENVIRONMENT CHECK ==="' >> start.sh && \
    echo 'echo "NODE_ENV: $NODE_ENV"' >> start.sh && \
    echo 'echo "NODE_OPTIONS: $NODE_OPTIONS"' >> start.sh && \
    echo 'echo "PORT: $PORT"' >> start.sh && \
    echo 'echo "=== STARTING APPLICATION ==="' >> start.sh && \
    echo 'npm run start 2>&1 | tee /tmp/app.log' >> start.sh && \
    echo 'echo "=== APPLICATION EXITED ==="' >> start.sh && \
    echo 'echo "Exit code: $?"' >> start.sh && \
    echo 'echo "=== FINAL LOG CONTENT ==="' >> start.sh && \
    echo 'cat /tmp/app.log' >> start.sh && \
    echo 'echo "=== NPM DEBUG LOGS ==="' >> start.sh && \
    echo 'cat /root/.npm/_logs/*.log 2>/dev/null || echo "No debug logs"' >> start.sh && \
    echo 'sleep 300' >> start.sh && \
    chmod +x start.sh

CMD ["./start.sh"]
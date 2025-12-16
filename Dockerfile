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

ENV NODE_ENV=production
ENV NODE_OPTIONS="--max-old-space-size=4096"

# Copy package.json and package-lock.json
COPY package*.json ./
RUN npm ci --only=production
RUN npx playwright install chromium
COPY . .
RUN npm run build

EXPOSE 3000

# Use production start (no watch mode)
CMD ["npm", "run", "start:prod"]
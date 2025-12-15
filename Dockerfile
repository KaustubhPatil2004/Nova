# Use official Node.js image
FROM node:20-alpine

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

CMD ["npm","start"]
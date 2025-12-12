# Use official Node.js image
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./
RUN npm ci
RUN npx playwright install

COPY . .

EXPOSE 3000

RUN npm run start:dev
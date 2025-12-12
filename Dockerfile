# Use official Node.js image
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./
RUN npm ci
RUN npx playwright install
ENV NODE_ENV=development 
RUN npm run build

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
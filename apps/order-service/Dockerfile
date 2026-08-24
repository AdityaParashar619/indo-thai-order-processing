FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
COPY apps/position-service/package.json apps/position-service/package.json
COPY apps/order-service/package.json apps/order-service/package.json
COPY apps/dashboard/package.json apps/dashboard/package.json
RUN npm ci
COPY apps/order-service apps/order-service
COPY data data
RUN npm run build --workspace order-service
CMD ["node", "apps/order-service/dist/main.js"]

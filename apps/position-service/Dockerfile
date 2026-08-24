FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
COPY apps/position-service/package.json apps/position-service/package.json
COPY apps/order-service/package.json apps/order-service/package.json
COPY apps/dashboard/package.json apps/dashboard/package.json
RUN npm ci
COPY apps/position-service apps/position-service
RUN npm run build --workspace position-service
EXPOSE 4001
CMD ["node", "apps/position-service/dist/server.js"]

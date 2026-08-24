FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY apps/position-service/package.json apps/position-service/package.json
COPY apps/order-service/package.json apps/order-service/package.json
COPY apps/dashboard/package.json apps/dashboard/package.json
RUN npm ci
COPY apps/dashboard apps/dashboard
RUN npm run build --workspace dashboard
FROM nginx:1.27-alpine
COPY apps/dashboard/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/dashboard/dist /usr/share/nginx/html
EXPOSE 80

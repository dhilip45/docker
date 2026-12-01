# Stage 1: build the React UI
FROM node:20-alpine AS build
WORKDIR /ui
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

# Stage 2: nginx serves the UI and proxies /api to the server.
# Files in /etc/nginx/templates/*.template are processed with envsubst at start-up.
FROM nginx:1.27-alpine
ENV SERVER_PORT=5000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /ui/dist /usr/share/nginx/html
EXPOSE 80

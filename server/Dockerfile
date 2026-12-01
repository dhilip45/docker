FROM node:20-alpine
# git + docker CLI: clones repos and builds images on the host daemon via docker.sock
RUN apk add --no-cache git docker-cli openssh-client ca-certificates
WORKDIR /app/server
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
EXPOSE 5000
CMD ["node", "src/server.js"]

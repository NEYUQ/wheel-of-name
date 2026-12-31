FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Not `npm ci`: a lock file written on Windows lacks some Linux-only optional packages.
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist dist
COPY server/server.js server/
USER node
EXPOSE 3000
CMD ["node", "server/server.js"]

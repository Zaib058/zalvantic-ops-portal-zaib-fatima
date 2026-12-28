# One image with the API and the React app, used for the free deployment.
FROM node:22-slim AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build

FROM node:22-slim AS server
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --ignore-scripts
COPY server/tsconfig.json server/tsconfig.build.json ./
COPY server/src ./src
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
ENV CLIENT_DIST=/app/public
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY --from=server /app/dist ./dist
COPY --from=client /client/dist ./public
USER node
CMD ["node", "dist/server.js"]

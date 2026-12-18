FROM node:22-bookworm-slim
WORKDIR /srv
RUN npm install --omit=dev @durable-streams/server@0.3.9
COPY server.mjs .
CMD ["node", "server.mjs"]

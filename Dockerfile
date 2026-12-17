FROM node:22-alpine

WORKDIR /app

COPY package.json server.json glama.json ./
COPY bin/ ./bin/

RUN chmod +x /app/bin/myrlin-mcp.mjs \
    && chown -R node:node /app

USER node

CMD ["node", "/app/bin/myrlin-mcp.mjs"]

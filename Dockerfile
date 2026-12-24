FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
RUN mkdir -p /data && chown node:node /data /app
ENV HOST=0.0.0.0 PORT=3080 DATA_DIR=/data
USER node
RUN node --test tests/network.test.mjs
EXPOSE 3080
CMD ["node","server.mjs"]

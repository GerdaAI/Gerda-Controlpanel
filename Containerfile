FROM docker.io/library/node:24-alpine
WORKDIR /app
COPY server server
COPY site site
COPY admin admin
# The database lives here. Mount a volume on it.
RUN mkdir /data && chown node:node /data
VOLUME /data
ENV DATA_DIR=/data PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server/server.js"]

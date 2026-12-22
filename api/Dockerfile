FROM node:22-alpine
WORKDIR /app
COPY api/package.json api/index.js ./
EXPOSE 3001
USER node
CMD ["node", "index.js"]

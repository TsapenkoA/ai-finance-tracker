FROM node:24-alpine

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
RUN chown node:node /app /app/node_modules

COPY --chown=node:node index.html tsconfig.json vite.config.ts ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public
USER node

EXPOSE 5173
CMD ["npm", "run", "dev"]

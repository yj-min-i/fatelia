# 운영 배포용 예시 이미지 (단일 서버 + SQLite 볼륨)
FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=8787 DATABASE_PATH=/data/fatelia.db
VOLUME ["/data"]
EXPOSE 8787
CMD ["npx", "tsx", "--disable-warning=ExperimentalWarning", "server/index.ts"]

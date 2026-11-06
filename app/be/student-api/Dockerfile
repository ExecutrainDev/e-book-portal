# ---------- 1. install dependency ----------
FROM node:24-alpine AS deps
WORKDIR /workspace
COPY package*.json ./
COPY app/fe/package.json ./app/fe/package.json
COPY app/student-fe/package.json ./app/student-fe/package.json
COPY app/be/student-api/package.json ./app/be/student-api/package.json
COPY app/be/internal-api/package.json ./app/be/internal-api/package.json
COPY gateway/package.json ./gateway/package.json
COPY packages/shared-types/package.json ./packages/shared-types/package.json
COPY packages/config/package.json ./packages/config/package.json
COPY packages/logger/package.json ./packages/logger/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/auth/package.json ./packages/auth/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
 
# ---------- 2. build ----------
FROM deps AS development
COPY . .

FROM development AS build
RUN npm run build --workspace packages/shared-types
RUN npm run build --workspace packages/config --if-present
RUN npm run build --workspace packages/logger --if-present
WORKDIR /workspace/app/be/student-api
RUN npm run build
RUN test -s dist/server.js
 
# ---------- 3. runtime ----------
FROM node:24-alpine AS runner
ENV NODE_ENV=production
WORKDIR /workspace
COPY --from=build /workspace ./
# Copy the compiled entry point explicitly into the runtime image so the
# production start command cannot silently lose it during the workspace copy.
COPY --from=build /workspace/app/be/student-api/dist ./app/be/student-api/dist
WORKDIR /workspace/app/be/student-api
RUN test -s dist/server.js
EXPOSE 4001
CMD ["npm", "run", "start"]

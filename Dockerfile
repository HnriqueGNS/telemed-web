# Imagem do front: build com Node e entrega estática com nginx sem privilégios (porta 8080).
# A API não passa por aqui: o proxy de borda encaminha /api para ela (veja o guia de implantação da API).

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS final
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

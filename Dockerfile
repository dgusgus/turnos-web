# ---- build ----
FROM node:22-alpine AS build
RUN npm install -g pnpm@10
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Las variables VITE_* se "queman" en el build (no se pueden cambiar después sin reconstruir).
# Por defecto la API se pide en la MISMA dirección del sitio (/api/v1): el nginx la reenvía.
ARG VITE_API_URL=/api/v1
ARG VITE_APP_NAME="Turnos y Citas"
ARG VITE_RUBRO=colegio
ARG VITE_LOCALE=es-BO
ARG VITE_TIMEZONE=America/La_Paz
ARG VITE_TURNSTILE_SITE_KEY=
ENV VITE_API_URL=$VITE_API_URL VITE_APP_NAME=$VITE_APP_NAME VITE_RUBRO=$VITE_RUBRO \
    VITE_LOCALE=$VITE_LOCALE VITE_TIMEZONE=$VITE_TIMEZONE \
    VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
RUN pnpm build

# ---- runtime ----
FROM nginx:1.27-alpine
# Lo que está en /etc/nginx/templates/*.template se procesa al arrancar (reemplaza ${VARIABLES}).
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV API_UPSTREAM=http://api:3000
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost/healthz || exit 1

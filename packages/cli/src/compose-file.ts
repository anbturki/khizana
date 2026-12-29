import { projectName } from "./docker";
import { FILE_MARK, type Install } from "./home";

export const INSTALL_LABEL = "io.khizana.install";
export const VOLUMES = ["postgres", "files"] as const;
const WEB_PORT = 3960;
const API_PORT = 3961;
export const API_ADDRESS = `http://api:${API_PORT}`;

// Compose expands $NAME in values, and a JSON string is also a valid YAML string.
function text(value: string): string {
  return JSON.stringify(value.replaceAll("$", "$$$$"));
}

function shared(install: Install): string {
  return `    restart: unless-stopped
    labels:
      ${INSTALL_LABEL}: ${text(install.id)}
    logging:
      driver: json-file
      options: { max-size: 10m, max-file: "3" }`;
}

const LOCKED_DOWN = `    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]`;

export function composeFile(install: Install, webAppUrl: string): string {
  const { api, web } = install.images;
  const volumes = VOLUMES.map(
    (name) => `  ${name}:\n    labels:\n      ${INSTALL_LABEL}: ${text(install.id)}`,
  );
  return `${FILE_MARK} It is written again by every start; change settings.env instead.
name: ${projectName(install)}
services:
  postgres:
    image: postgres:17-alpine
${shared(install)}
    env_file:
      - { path: ./postgres.env, format: raw }
    volumes:
      - postgres:/var/lib/postgresql/data
    healthcheck:
      test: [CMD-SHELL, 'pg_isready -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"']
      interval: 3s
      timeout: 3s
      retries: 20
  migrate:
    image: ${text(api)}
    command: [bun, dist/packages/db/src/scripts/migrate.js]
    restart: "no"
    labels:
      ${INSTALL_LABEL}: ${text(install.id)}
${LOCKED_DOWN}
    env_file:
      - { path: ./migrate.env, format: raw }
    depends_on:
      postgres: { condition: service_healthy }
  api:
    image: ${text(api)}
${shared(install)}
${LOCKED_DOWN}
    env_file:
      - { path: ./settings.env, format: raw }
      - { path: ./database.env, format: raw }
    environment:
      PORT: "${API_PORT}"
      STORAGE_DIR: /data/files
    extra_hosts: ["host.docker.internal:host-gateway"]
    volumes:
      - files:/data/files
    depends_on:
      migrate: { condition: service_completed_successfully }
  web:
    image: ${text(web)}
${shared(install)}
${LOCKED_DOWN}
    environment:
      WEB_APP_URL: ${text(webAppUrl)}
      API_INTERNAL_URL: ${API_ADDRESS}
    ports: ["127.0.0.1:${install.port}:${WEB_PORT}"]
    depends_on:
      api: { condition: service_healthy }
volumes:
${volumes.join("\n")}
`;
}

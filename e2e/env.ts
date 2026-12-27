/**
 * Environment shared by the PHP server Playwright starts and the DB setup script.
 * Defaults match .devcontainer/docker-compose.yml and the CI MySQL service; override
 * any of them by setting the variable before running the tests.
 */
/** Must match production (PHP 8.3). PHP 8.4 is untested: Twig 3.7 produced invalid PHP on it, before the upgrade to 3.31. */
export const PHP_BINARY = process.env.PHP_BINARY ?? "php";

export const PORT = process.env.E2E_PORT ?? "8080";
export const BASE_URL = `http://127.0.0.1:${PORT}`;

export const APP_ENV: Record<string, string> = {
  DB_HOSTNAME: process.env.DB_HOSTNAME ?? "127.0.0.1",
  DB_DATABASE: process.env.DB_DATABASE ?? "db",
  DB_USERNAME: process.env.DB_USERNAME ?? "user",
  DB_PASSWORD: process.env.DB_PASSWORD ?? "pass",
  DB_PORT: process.env.DB_PORT ?? "3306",
  DEV_MODE: "true",
  CONFIG_ROOTURL: BASE_URL,
};

/**
 * The web server's environment. It is not given CONFIG_ROOTURL: an environment variable wins over the database,
 * and tests change the Root URL by writing to the config table. setup/seed.php stores it in the database instead.
 */
export const { CONFIG_ROOTURL: _seededRootUrl, ...SERVER_ENV } = APP_ENV;

/** Seeded by db/seeds/DefaultUserSeeder.php */
export const TEST_USER = { email: "test@example.com", password: "password!" };

<?php
/**
 * Reports on the server configuration (see src/common/libs/Config/Config.php). Run it on the server, with the same
 * environment variables (DB_HOSTNAME etc.) as the web server - in Docker, with `docker exec`:
 *
 *   docker exec -it adamrms php bin/config.php check
 *
 * Commands:
 *   check                      Lists the settings that environment variables set (names only, never values), and
 *                              anything wrong with them: values that can't be used, and CONFIG_ variables that
 *                              don't match a setting. The Docker image runs this each time it starts.
 *
 * Exits with 0 if nothing is wrong, 1 if there are warnings, and 2 for a usage error.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../src/common/libs/Config/Config.php';

if (($argv[1] ?? null) !== "check" or count($argv) > 2) {
    fwrite(STDERR, "Usage: php bin/config.php check\n");
    exit(2);
}

$DBLIB = new MysqliDb([
    'host' => getenv('DB_HOSTNAME'),
    'username' => getenv('DB_USERNAME'),
    'password' => getenv('DB_PASSWORD'),
    'db' => getenv('DB_DATABASE'),
    'port' => getenv('DB_PORT') ?: 3306,
    'charset' => 'utf8mb4'
]);
$CONFIGCLASS = new Config;

foreach ($CONFIGCLASS->formArrayBuild() as $key => $field) {
    if ($field['environment']['variable'] !== null) echo "AdamRMS - " . $key . " is set by " . $field['environment']['variable'] . "\n";
}
$warnings = $CONFIGCLASS->environmentWarnings();
foreach ($warnings as $warning) echo "AdamRMS - WARNING: " . $warning . "\n";
foreach ($CONFIGCLASS->CONFIG_MISSING_VALUES as $key) echo "AdamRMS - " . $key . " has no value yet: open AdamRMS in a browser to finish setting up, or set " . $CONFIGCLASS->environmentVariables($key)[0] . "\n";
exit(count($warnings) > 0 ? 1 : 0);

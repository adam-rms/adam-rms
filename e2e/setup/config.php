<?php
// Test-only: drives the Config class from the command line, so specs can run it with environment variables the
// web server wasn't started with.
//   php config.php build                 - every setting: its value, where it comes from and its environment variables
//   php config.php save <form json>      - saves a submitted config page, prints true or the errors
//   php config.php setup <form json>     - the same for the first-run setup form
//   php config.php warnings              - what's wrong with the environment variables
require_once __DIR__ . '/../../vendor/autoload.php';
require_once __DIR__ . '/../../src/common/libs/Config/Config.php';
$_SERVER['HTTP_HOST'] = 'localhost';
$DBLIB = new MysqliDb([
    'host' => getenv('DB_HOSTNAME'),
    'username' => getenv('DB_USERNAME'),
    'password' => getenv('DB_PASSWORD'),
    'db' => getenv('DB_DATABASE'),
    'port' => getenv('DB_PORT') ?: 3306,
    'charset' => 'utf8mb4'
]);
$CONFIGCLASS = new Config;

switch ($argv[1] ?? null) {
    case "build":
        $settings = [];
        foreach ($CONFIGCLASS->formArrayBuild() as $key => $field) {
            $settings[$key] = ["value" => $field['value'], "source" => $field['source'], "type" => $field['form']['type'], "environment" => $field['environment']];
        }
        echo json_encode(["settings" => $settings, "missing" => $CONFIGCLASS->CONFIG_MISSING_VALUES]);
        break;
    case "save":
    case "setup":
        echo json_encode($CONFIGCLASS->formArrayProcess(json_decode($argv[2], true), $argv[1] === "setup"));
        break;
    case "warnings":
        echo json_encode($CONFIGCLASS->environmentWarnings());
        break;
    default:
        exit("Unknown command\n");
}

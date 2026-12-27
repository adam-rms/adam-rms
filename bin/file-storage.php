<?php
/**
 * Manages the files AdamRMS has stored (see src/common/libs/FileStorage/FileStorage.php). Run it on the server, with the
 * same environment variables (DB_HOSTNAME etc.) as the web server - in Docker, with `docker exec`:
 *
 *   docker exec -it adamrms php bin/file-storage.php status
 *
 * Commands:
 *   status                     How many files each storage driver holds, and whether the local folder can be written to
 *   verify [--driver=S3|Local] Checks every file that should be stored is there, and lists any that aren't
 *   migrate --to=S3|Local      Copies every file held by the other driver to this one, and records the move.
 *        [--dry-run]           List the files that would be moved, without moving them
 *        [--delete-source]     Delete each file from the old driver once it has been copied
 *        [--limit=N]           Move at most N files (run again to move the rest)
 *   purge [--days=30]          Permanently removes locally stored files deleted more than this many days ago
 *        [--dry-run]           List the files that would be removed, without removing them
 *
 * Exits with 0 on success, 1 if anything failed (a file was missing or couldn't be moved), and 2 for a usage error.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../src/common/libs/Config/Config.php';
require_once __DIR__ . '/../src/common/libs/FileStorage/FileStorage.php';

function usage($message = null)
{
    if ($message) fwrite(STDERR, $message . "\n\n");
    $docs = file_get_contents(__FILE__);
    preg_match('/Commands:\n(.*?)\n \*\n/s', $docs, $matches);
    fwrite(STDERR, "Usage: php bin/file-storage.php <command> [options]\n\n" . preg_replace('/^ \* ?/m', '', $matches[1] ?? '') . "\n");
    exit(2);
}

$command = $argv[1] ?? null;
$options = [];
foreach (array_slice($argv, 2) as $argument) {
    if (!preg_match('/^--([a-z-]+)(?:=(.*))?$/', $argument, $match)) usage("Unknown argument " . $argument);
    $options[$match[1]] = $match[2] ?? true;
}
$known = ["status" => [], "verify" => ["driver"], "migrate" => ["to", "dry-run", "delete-source", "limit"], "purge" => ["days", "dry-run"]];
if (!isset($known[$command])) usage($command ? "Unknown command " . $command : null);
foreach (array_keys($options) as $option) {
    if (!in_array($option, $known[$command])) usage("Unknown option --" . $option . " for " . $command);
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
$CONFIG = $CONFIGCLASS->getConfigArray();

/** Files that are stored and haven't been deleted (or are deleted but not yet removed, when $includeDeleted) */
function storedFiles($driver = null, $includeDeleted = false)
{
    global $DBLIB;
    $DBLIB->where("s3files_meta_physicallyStored", 1);
    if (!$includeDeleted) $DBLIB->where("(s3files_meta_deleteOn >= '" . date("Y-m-d H:i:s") . "' OR s3files_meta_deleteOn IS NULL)");
    if ($driver === "S3") $DBLIB->where("(s3files_storage = 'S3' OR s3files_storage IS NULL)");
    elseif ($driver !== null) $DBLIB->where("s3files_storage", $driver);
    $DBLIB->orderBy("s3files_id", "ASC");
    return $DBLIB->get("s3files", null, ["s3files_id", "s3files_path", "s3files_filename", "s3files_extension", "s3files_storage", "s3files_meta_size", "s3files_meta_deleteOn"]);
}

function driverOption($value, $name)
{
    if (!in_array($value, FileStorage::DRIVERS, true)) usage("--" . $name . " must be " . implode(" or ", FileStorage::DRIVERS));
    return $value;
}

function humanSize($bytes)
{
    $units = ["B", "KB", "MB", "GB", "TB"];
    $unit = 0;
    while ($bytes >= 1024 and $unit < count($units) - 1) {
        $bytes /= 1024;
        $unit++;
    }
    return round($bytes, 1) . " " . $units[$unit];
}

switch ($command) {
    case "status":
        echo "File storage:          " . $CONFIGCLASS->get('FILES_ENABLED') . "\n";
        echo "New uploads go to:     " . FileStorage::configured()->name() . "\n";
        $folder = LocalFileStorage::basePath();
        if ($folder === "") echo "Local storage folder:  " . $CONFIGCLASS->get('FILES_LOCAL_PATH') . " (NOT AN ABSOLUTE PATH)\n\n";
        else echo "Local storage folder:  " . $folder . (is_dir($folder) ? (is_writable($folder) ? " (writable)" : " (NOT WRITABLE)") : " (does not exist yet)") . "\n\n";
        foreach (FileStorage::DRIVERS as $driver) {
            $files = storedFiles($driver);
            echo str_pad($driver . ":", 7) . count($files) . " files, " . humanSize(array_sum(array_column($files, "s3files_meta_size"))) . "\n";
        }
        exit(0);

    case "verify":
        $driver = isset($options['driver']) ? driverOption($options['driver'], "driver") : null;
        $missing = 0;
        $files = storedFiles($driver);
        foreach ($files as $file) {
            if (!FileStorage::forFile($file)->exists(FileStorage::key($file))) {
                $missing++;
                echo "Missing: file " . $file['s3files_id'] . " (" . FileStorage::forFile($file)->name() . ": " . FileStorage::key($file) . ")\n";
            }
        }
        echo count($files) . " files checked, " . $missing . " missing\n";
        exit($missing > 0 ? 1 : 0);

    case "migrate":
        if (!isset($options['to'])) usage("migrate needs --to=" . implode("|", FileStorage::DRIVERS));
        $to = FileStorage::driver(driverOption($options['to'], "to"));
        $from = FileStorage::driver($to->name() === "S3" ? "Local" : "S3");
        $dryRun = isset($options['dry-run']);
        $limit = isset($options['limit']) ? (int) $options['limit'] : null;
        //Deleted files that haven't been removed yet are moved too, as they could still be restored
        $files = storedFiles($from->name(), true);
        if ($limit !== null) $files = array_slice($files, 0, max(0, $limit));
        $moved = 0;
        $failed = 0;
        foreach ($files as $file) {
            $key = FileStorage::key($file);
            if ($dryRun) {
                echo "Would move file " . $file['s3files_id'] . ": " . $key . "\n";
                continue;
            }
            $temporary = tempnam(sys_get_temp_dir(), "adamrms-file-");
            if (!$from->download($key, $temporary)) {
                $failed++;
                echo "FAILED to read file " . $file['s3files_id'] . " from " . $from->name() . ": " . $key . "\n";
            } elseif (!$to->put($key, $temporary, LocalFileStorage::mimeType($file['s3files_extension'])) or !$to->exists($key)) {
                $failed++;
                echo "FAILED to store file " . $file['s3files_id'] . " in " . $to->name() . ": " . $key . "\n";
            } else {
                $DBLIB->where("s3files_id", $file['s3files_id']);
                $DBLIB->update("s3files", ["s3files_storage" => $to->name()]);
                if (isset($options['delete-source']) and !$from->delete($key)) echo "Moved file " . $file['s3files_id'] . " but couldn't delete it from " . $from->name() . ": " . $key . "\n";
                $moved++;
                echo "Moved file " . $file['s3files_id'] . ": " . $key . "\n";
            }
            @unlink($temporary);
        }
        echo ($dryRun ? count($files) . " files would be moved" : $moved . " files moved to " . $to->name() . ", " . $failed . " failed") . "\n";
        if (!$dryRun and $to->name() !== FileStorage::configured()->name()) echo "New uploads still go to " . FileStorage::configured()->name() . ": change the File storage driver setting to " . $to->name() . " to store them there too.\n";
        exit($failed > 0 ? 1 : 0);

    case "purge":
        $days = isset($options['days']) ? $options['days'] : 30;
        if (!is_numeric($days) or $days < 0) usage("--days must be a number of days");
        $before = date("Y-m-d H:i:s", strtotime("-" . (int) $days . " days"));
        $dryRun = isset($options['dry-run']);
        $local = new LocalFileStorage();
        $removed = 0;
        $failed = 0;
        $DBLIB->where("s3files_storage", "Local");
        $DBLIB->where("s3files_meta_physicallyStored", 1);
        $DBLIB->where("s3files_meta_deleteOn", null, "IS NOT");
        $DBLIB->where("s3files_meta_deleteOn", $before, "<");
        $files = $DBLIB->get("s3files", null, ["s3files_id", "s3files_path", "s3files_filename", "s3files_extension", "s3files_storage"]);
        foreach ($files as $file) {
            $key = FileStorage::key($file);
            if ($dryRun) {
                echo "Would remove file " . $file['s3files_id'] . ": " . $key . "\n";
                continue;
            }
            if (!$local->delete($key)) {
                $failed++;
                echo "FAILED to remove file " . $file['s3files_id'] . ": " . $key . "\n";
                continue;
            }
            $DBLIB->where("s3files_id", $file['s3files_id']);
            $DBLIB->update("s3files", ["s3files_meta_physicallyStored" => 0]);
            $removed++;
            echo "Removed file " . $file['s3files_id'] . ": " . $key . "\n";
        }
        echo ($dryRun ? count($files) . " files would be removed" : $removed . " files removed, " . $failed . " failed") . "\n";
        exit($failed > 0 ? 1 : 0);
}

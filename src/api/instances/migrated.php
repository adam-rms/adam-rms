<?php
require_once __DIR__ . '/../apiHead.php';

use \Firebase\JWT\JWT;
use \Firebase\JWT\Key;

/**
 * Called by the new version of AdamRMS, server to server, when a business has finished moving there.
 * Suspends the business here with the reason type "migrated", and keeps the address of its new
 * organisation as the reason, so members who sign in here are sent there. Billing webhooks then
 * leave it alone. A server admin can undo it from the server instances page.
 *
 * The request is a short-lived statement signed with MIGRATE_SIGNING_KEY, the key the new version
 * already holds. It must be addressed to this endpoint (`aud`) and say what it is for (`purpose`),
 * so a statement made for anything else, such as the migrate page's, is refused.
 */
$signingKey = $CONFIGCLASS->get('MIGRATE_SIGNING_KEY');
if (!$signingKey or strlen($signingKey) < 32) {
    http_response_code(404);
    finish(false, ["code" => "NOT_ENABLED", "message" => "Migration isn't enabled on this installation"]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST' or !isset($_POST['assertion']) or !is_string($_POST['assertion'])) {
    http_response_code(400);
    finish(false, ["code" => "BAD_REQUEST", "message" => "Send an assertion"]);
}

try {
    JWT::$leeway = 30;
    $claims = (array) JWT::decode($_POST['assertion'], new Key($signingKey, 'HS256'));
} catch (Exception $e) {
    http_response_code(401);
    finish(false, ["code" => "INVALID_ASSERTION", "message" => "The assertion isn't valid"]);
}

$movedTo = isset($claims['url']) ? filter_var($claims['url'], FILTER_VALIDATE_URL) : false;
if ($movedTo and parse_url($movedTo, PHP_URL_SCHEME) !== "https" and !$CONFIG['DEV']) $movedTo = false;
if (
    ($claims['aud'] ?? null) !== $CONFIG['ROOTURL'] . "/api/instances/migrated.php" or
    ($claims['purpose'] ?? null) !== "MARK_MOVED" or
    !isset($claims['instances_id']) or !is_numeric($claims['instances_id']) or
    !isset($claims['exp'], $claims['iat']) or $claims['exp'] - $claims['iat'] > 300 or
    !$movedTo or strlen($movedTo) > 200
) {
    http_response_code(401);
    finish(false, ["code" => "INVALID_ASSERTION", "message" => "The assertion isn't valid"]);
}

$instanceId = (int) $claims['instances_id'];
$DBLIB->where('instances_id', $instanceId);
$DBLIB->where('instances_deleted', 0);
$instance = $DBLIB->getOne('instances', ['instances_id']);
if (!$instance) {
    http_response_code(404);
    finish(false, ["code" => "NOT_FOUND", "message" => "Business not found"]);
}

$DBLIB->where('instances_id', $instanceId);
if (!$DBLIB->update('instances', [
    "instances_suspended" => 1,
    "instances_suspendedReasonType" => "migrated",
    "instances_suspendedReason" => $movedTo,
], 1)) finish(false, ["code" => "DATABASE_ERROR", "message" => "Couldn't mark the business as moved"]);

$bCMS->auditLog("MIGRATED", "instances", "Moved to the new version of AdamRMS: " . $movedTo, null, null, null, $instanceId);
finish(true, null, ["instances_id" => $instanceId, "url" => $movedTo]);

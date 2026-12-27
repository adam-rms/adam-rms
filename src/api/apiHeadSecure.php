<?php
require_once __DIR__ . '/apiHead.php';

if (!$GLOBALS['AUTH']->login) {
    if ($CONFIG['DEV']) finish(false,["message"=>"AUTH FAIL - " . $GLOBALS['AUTH']->debug]);
    else finish(false,["code" => "AUTH", "message"=>"AUTH FAIL"]);
}
// Refuse a request that another site could have made the user's browser send. An endpoint that is opened as a link or an image can't send
// the token, so it sets $CSRF_EXEMPT before including this file, which is only safe if it changes nothing or checks the request another way.
if (empty($CSRF_EXEMPT) and $AUTH->usesSessionCookie() and !$AUTH->csrfTokenSent()) {
    http_response_code(403);
    finish(false, ["code" => "CSRF", "message" => "This page is out of date, perhaps because you have logged in again since opening it. Please reload it and try again."]);
}
unset($_POST['csrf_token'], $_GET['csrf_token']); //Some endpoints use every field they're sent as a column name, and it shouldn't be logged

if (!$CONFIG['DEV']) {
    Sentry\configureScope(function (Sentry\State\Scope $scope): void {
        $scope->setUser(['username' => $GLOBALS['AUTH']->data['users_username'],"id"=> $GLOBALS['AUTH']->data['users_userid']]);
        if ($GLOBALS['AUTH']->data['instance']) $scope->setExtra('instances_id', $AUTH->data['instance']['instances_id']);
    });
} elseif (!$AUTH->serverPermissionCheck("USE-DEV") and !$GLOBALS['AUTH']->data['viewSiteAs']) finish(false,["message"=>"Can't use dev site"]);

// As headSecure.php does for pages, refuse a suspended business everything except what the suspension page and the server admin pages need
if ($AUTH->data['instance'] and $AUTH->data['instance']['instances_suspended'] == 1) {
    $apiPath = substr(realpath($_SERVER['SCRIPT_FILENAME']), strlen(__DIR__) + 1);
    if (!preg_match('#^(account/|server/|instances/(list|switch|addUserFromCode|addUserFromTrustedDomain|editInstanceServerAdmin|delete|unDelete|permanentlyDelete)\.php$|permissions/permissionsEditor\.php$|file/avatarGen\.php$)#', $apiPath)) {
        finish(false, ["code" => "INSTANCE-SUSPENDED", "message" => "This business is suspended"]);
    }
}

$PAGEDATA['AUTH'] = $GLOBALS['AUTH'];
$PAGEDATA['USERDATA'] = $GLOBALS['AUTH']->data;
$PAGEDATA['USERDATA']['users_email_md5'] = md5($PAGEDATA['USERDATA']['users_email']);

$analyticsPayload = $bCMS->sanitizeLoggedPayload($_POST);
$DBLIB->insert("analyticsEvents", [
    "analyticsEvents_timestamp" => date ("Y-m-d H:i:s"),
    "users_userid" => $AUTH->data['users_userid'],
    "adminUser_users_userid" => $AUTH->data['viewSiteAs'] ? $AUTH->data['viewSiteAs']['users_userid'] : null,
    "authTokens_id" => $AUTH->data['authTokens_id'],
    "instances_id" => $AUTH->data['instance'] ?  $AUTH->data['instance']['instances_id'] : null,
    "analyticsEvents_path" => strtok($_SERVER["REQUEST_URI"], '?'),
    "analyticsEvents_action" => "API-CALL",
    "analyticsEvents_payload" => ($analyticsPayload !== null && strlen($analyticsPayload) > 65535) ? null : $analyticsPayload,
]);
if (mt_rand(1, 1000) === 1) $bCMS->pruneAnalyticsEvents(); // Every so often, clear out a batch of events older than the retention period so the table can't grow without limit

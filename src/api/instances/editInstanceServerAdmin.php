<?php
require_once __DIR__ . '/../apiHeadSecure.php';

if (!$AUTH->serverPermissionCheck("INSTANCES:EDIT")) die("404");

$array = [];
foreach ($_POST['formData'] as $item) {
    $array[$item['name']] = $item['value'];
}
if (strlen($array['instances_id']) < 1) finish(false, ["code" => "PARAM-ERROR", "message" => "No data for action"]);
//Only the fields the server's businesses page edits, so a form saved from before an upgrade can't name a column that has since gone
$update = array_intersect_key($array, array_flip(["instances_name", "instances_serverNotes", "instances_suspended", "instances_suspendedReason", "instances_storageLimit", "instances_storageEnabled", "instances_userLimit", "instances_assetLimit", "instances_projectLimit"]));
if (count($update) < 1) finish(false, ["code" => "PARAM-ERROR", "message" => "No data for action"]);
foreach (["instances_userLimit", "instances_assetLimit", "instances_projectLimit"] as $limit) {
    if (isset($update[$limit]) and (!ctype_digit((string) $update[$limit]) or strlen((string) $update[$limit]) > 10 or $update[$limit] > 2147483647)) finish(false, ["code" => "PARAM-ERROR", "message" => "Limits must be whole numbers, 0 is unlimited"]);
}

$DBLIB->where("instances_deleted", 0);
$DBLIB->where("instances_id", $array['instances_id']);
$category = $DBLIB->update("instances", $update);
if (!$category) finish(false);

$bCMS->auditLog("EDIT", "instances", json_encode(["instances_id" => $array['instances_id']] + $update), $AUTH->data['users_userid']);
finish(true);

/** @OA\Post(
 *     path="/instances/editInstanceServerAdmin.php", 
 *     summary="Edit Instance Server Config", 
 *     description="Edit an instance as a server administrator. Sets the name, the server notes, whether the instance is suspended (and why), its storage limit, whether it can store files, and its limits on users, assets and projects.", 
 *     operationId="editInstanceServerAdmin", 
 *     tags={"instances"}, 
 *     @OA\Response(
 *         response="200", 
 *         description="Success",
 *         @OA\MediaType(
 *             mediaType="application/json", 
 *             @OA\Schema( 
 *                 type="object", 
 *                 @OA\Property(
 *                     property="result", 
 *                     type="boolean", 
 *                     description="Whether the request was successful",
 *                 ),
 *                 @OA\Property(
 *                     property="response", 
 *                     type="array", 
 *                     description="A null Array",
 *                 ),
 *             ),
 *         ),
 *     ), 
 *     @OA\Response(
 *         response="default", 
 *         description="Error",
 *         @OA\MediaType(
 *             mediaType="application/json", 
 *             @OA\Schema( 
 *                 type="object", 
 *                 @OA\Property(
 *                     property="result", 
 *                     type="boolean", 
 *                     description="Whether the request was successful",
 *                 ),
 *                 @OA\Property(
 *                     property="error", 
 *                     type="array", 
 *                     description="An Array containing an error code and a message",
 *                 ),
 *             ),
 *         ),
 *     ), 
 *     @OA\Parameter(
 *         name="formData",
 *         in="query",
 *         description="The instance data to manipulate",
 *         required="true", 
 *         @OA\Schema(
 *             type="object", 
 *             @OA\Property(
 *                 property="instances_id", 
 *                 type="integer", 
 *                 description="The ID of the instance",
 *             ),
 *             @OA\Property(
 *                 property="instances_name", 
 *                 type="string", 
 *                 description="The instance name",
 *             ),
 *             @OA\Property(
 *                 property="instances_serverNotes", 
 *                 type="string", 
 *                 description="Notes only server administrators can see",
 *             ),
 *             @OA\Property(
 *                 property="instances_suspended", 
 *                 type="integer", 
 *                 description="1 to suspend the instance, 0 to enable it",
 *             ),
 *             @OA\Property(
 *                 property="instances_suspendedReason", 
 *                 type="string", 
 *                 description="The reason shown to the instance's users whilst it is suspended",
 *             ),
 *             @OA\Property(
 *                 property="instances_storageLimit", 
 *                 type="integer", 
 *                 description="The storage limit in bytes, 0 is unlimited",
 *             ),
 *             @OA\Property(
 *                 property="instances_storageEnabled", 
 *                 type="integer", 
 *                 description="1 if the instance can store files, 0 if not",
 *             ),
 *             @OA\Property(
 *                 property="instances_userLimit", 
 *                 type="integer", 
 *                 description="The most users the instance can have, 0 is unlimited",
 *             ),
 *             @OA\Property(
 *                 property="instances_assetLimit", 
 *                 type="integer", 
 *                 description="The most assets the instance can have, 0 is unlimited",
 *             ),
 *             @OA\Property(
 *                 property="instances_projectLimit", 
 *                 type="integer", 
 *                 description="The most projects the instance can have, 0 is unlimited",
 *             ),
 *         ),
 *     ), 
 * )
 */

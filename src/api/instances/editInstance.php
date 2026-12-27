<?php
require_once __DIR__ . '/../apiHeadSecure.php';

if (!$AUTH->instancePermissionCheck("BUSINESS:BUSINESS_SETTINGS:EDIT")) die("Sorry - you can't access this page");
$array = [];
if (!isset($_POST['formData'])) die("404");
foreach ($_POST['formData'] as $item) {
    if ($item['value'] == '') $item['value'] = null;
    $array[$item['name']] = $item['value'];
}

if (isset($array['instances_termsAndPayment'])) $array['instances_termsAndPayment'] = $bCMS->cleanString($array['instances_termsAndPayment']);
if (isset($array['instances_quoteTerms'])) $array['instances_quoteTerms'] = $bCMS->cleanString($array['instances_quoteTerms']);
if (isset($array['instances_weekStartDates'])) { //A JSON object of week start date => label, which the calendars read
    $weekLabels = json_decode((string) $array['instances_weekStartDates'], true);
    if (!is_array($weekLabels)) finish(false, ["code" => "PARAM-ERROR", "message" => "The week labels could not be read"]);
    $cleanWeekLabels = [];
    foreach ($weekLabels as $date => $label) {
        if (!is_string($date) or !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) or !(is_string($label) or is_int($label) or is_float($label))) finish(false, ["code" => "PARAM-ERROR", "message" => "Each week label needs a date and some text"]);
        $cleanWeekLabels[$date] = mb_substr((string) $label, 0, 100, 'UTF-8');
    }
    $array['instances_weekStartDates'] = json_encode((object) $cleanWeekLabels);
}
if (array_key_exists('instances_hideWeekRates', $array)) $array['instances_hideWeekRates'] = filter_var($array['instances_hideWeekRates'], FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
if (isset($array['instances_assetTagPattern'])) { //Empty is null, which goes back to the default pattern
    if (!is_string($array['instances_assetTagPattern']) or mb_strlen($array['instances_assetTagPattern'], 'UTF-8') > 200 or !preg_match(ASSET_TAG_PATTERN_REGEX, $array['instances_assetTagPattern'], $matches) or mb_strlen($matches[1], 'UTF-8') + ASSET_TAG_COUNTER_MAX_LENGTH + mb_strlen($matches[3], 'UTF-8') > 200) {
        finish(false, ["code" => "PARAM-ERROR", "message" => "Enter a pattern with one counter such as E-{7}. The counter can be {1} to {18}, and there can be up to 182 other characters."]);
    }
}

$DBLIB->where("instances_id",$AUTH->data['instance']["instances_id"]);
$result = $DBLIB->update("instances", array_intersect_key($array, array_flip(["instances_name", "instances_address", "instances_phone", "instances_email", "instances_website", "instances_weekStartDates", "instances_logo", "instances_emailHeader", "instances_termsAndPayment", "instances_quoteTerms", "instances_cableColours", "instances_assetTagPattern", "instances_hideWeekRates"])));
echo $DBLIB->getLastError();
if (!$result) finish(false, ["code" => "UPDATE-FAIL", "message"=> "Could not update instance"]);
else {
    $bCMS->auditLog("EDIT-INSTANCE", "instances", json_encode($array), $AUTH->data['users_userid'],null, $AUTH->data['instance']["instances_id"]);
    finish(true);
}

/** @OA\Post(
 *     path="/instances/editInstance.php", 
 *     summary="Edit Instance", 
 *     description="Edit an instance  
Requires Instance Permission BUSINESS:BUSINESS_SETTINGS:EDIT
", 
 *     operationId="editInstance", 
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
 *             ),
 *         ),
 *     ), 
 *     @OA\Parameter(
 *         name="formData",
 *         in="query",
 *         description="The instance data",
 *         required="true", 
 *         @OA\Schema(
 *             type="object", 
 *             @OA\Property(
 *                 property="instances_name", 
 *                 type="string", 
 *                 description="The instance name",
 *             ),
 *             @OA\Property(
 *                 property="instances_address", 
 *                 type="string", 
 *                 description="The instance address",
 *             ),
 *             @OA\Property(
 *                 property="instances_phone", 
 *                 type="string", 
 *                 description="The instance phone number",
 *             ),
 *             @OA\Property(
 *                 property="instances_email", 
 *                 type="string", 
 *                 description="The instance email",
 *             ),
 *             @OA\Property(
 *                 property="instances_website", 
 *                 type="string", 
 *                 description="The instance website",
 *             ),
 *             @OA\Property(
 *                 property="instances_weekStartDates", 
 *                 type="string", 
 *                 description="When the Instance's calendar start dates are",
 *             ),
 *             @OA\Property(
 *                 property="instances_logo", 
 *                 type="number", 
 *                 description="The file id for the instance logo",
 *             ),
 *             @OA\Property(
 *                 property="instances_emailHeader", 
 *                 type="number", 
 *                 description="The file id for the instance email header image",
 *             ),
 *             @OA\Property(
 *                 property="instances_termsAndPayment", 
 *                 type="string", 
 *                 description="undefined",
 *             ),
 *             @OA\Property(
 *                 property="instances_quoteTerms", 
 *                 type="string", 
 *                 description="undefined",
 *             ),
 *             @OA\Property(
 *                 property="instances_cableColours", 
 *                 type="json", 
 *                 description="undefined",
 *             ),
 *             @OA\Property(
 *                 property="instances_assetTagPattern", 
 *                 type="string", 
 *                 description="The pattern for auto-generated asset tags, with one counter whose number is its minimum digits (1 to 18), such as E-{7}. Empty for the default, A-{4}",
 *             ),
 *             @OA\Property(
 *                 property="instances_publicConfig", 
 *                 type="json", 
 *                 description="undefined",
 *             ),
 *             @OA\Property(
 *                 property="instances_trustedDomains", 
 *                 type="json", 
 *                 description="undefined",
 *             ),
 *         ),
 *     ), 
 * )
 */
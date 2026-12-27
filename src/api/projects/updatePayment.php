<?php
require_once __DIR__ . '/../apiHeadSecure.php';
require_once __DIR__ . '/../../common/libs/bCMS/projectFinance.php';

use Money\Currency;
use Money\Money;
use Money\Currencies\ISOCurrencies;
use Money\Exception\ParserException;
use Money\Parser\DecimalMoneyParser;

if (!$AUTH->instancePermissionCheck("PROJECTS:PROJECT_PAYMENTS:EDIT")) die("404");

if (!isset($_POST['formData']) or !is_array($_POST['formData'])) finish(false, ["code" => "PARAM-ERROR", "message" => "No data for action"]);
$array = [];
foreach ($_POST['formData'] as $item) {
    if (isset($item['name'], $item['value']) and is_string($item['name']) and is_string($item['value'])) $array[$item['name']] = $item['value'];
}
if (empty($array['payments_id'])) finish(false, ["code" => "PARAM-ERROR", "message" => "No data for action"]);

$DBLIB->where("projects.instances_id", $AUTH->data['instance']['instances_id']);
$DBLIB->where("projects.projects_deleted", 0);
$DBLIB->where("payments.payments_deleted", 0);
$DBLIB->join("projects", "payments.projects_id=projects.projects_id", "LEFT");
$DBLIB->where("payments.payments_id", $array['payments_id']);
$existing = $DBLIB->getone("payments", ["payments.payments_id", "payments.projects_id", "payments_type", "payments_amount", "payments_quantity", "payments_date"]);
if (!$existing) finish(false, ["code" => "NOT-FOUND", "message" => "Payment not found"]);

// A payment can't change type or move to another project, so those fields are ignored if they're sent
$data = array_intersect_key($array, array_flip(["payments_date", "payments_reference", "payments_method", "payments_quantity", "payments_supplier", "payments_comment", "payments_amount"]));

// Fields that are left out, and a blank date, quantity or amount, keep their current value. The date always has to be set, as otherwise MySQL sets it to now (ON UPDATE CURRENT_TIMESTAMP)
if (!empty($data['payments_date'])) {
    $timestamp = strtotime($data['payments_date']);
    if ($timestamp === false) finish(false, ["code" => "PARAM-ERROR", "message" => "Invalid payment date"]);
    $data['payments_date'] = date("Y-m-d H:i:s", $timestamp);
} else $data['payments_date'] = $existing['payments_date'];

if (isset($data['payments_quantity']) and $data['payments_quantity'] !== '') {
    $data['payments_quantity'] = filter_var($data['payments_quantity'], FILTER_VALIDATE_INT, ["options" => ["min_range" => 1]]);
    if ($data['payments_quantity'] === false) finish(false, ["code" => "PARAM-ERROR", "message" => "Quantity must be a whole number of at least 1"]);
} else $data['payments_quantity'] = $existing['payments_quantity'];

if (isset($data['payments_amount']) and $data['payments_amount'] !== '') {
    $moneyParser = new DecimalMoneyParser(new ISOCurrencies());
    try {
        $data['payments_amount'] = $moneyParser->parse($data['payments_amount'], new Currency($AUTH->data['instance']['instances_config_currency']))->getAmount();
    } catch (ParserException $e) {
        finish(false, ["code" => "PARAM-ERROR", "message" => "Invalid payment amount"]);
    }
} else $data['payments_amount'] = $existing['payments_amount'];

$projectFinanceCacher = new projectFinanceCacher($existing['projects_id']);

$DBLIB->where("payments_id", $existing['payments_id']);
$update = $DBLIB->update("payments", $data, 1);
if (!$update) finish(false);

// Take the old total off the project's running totals and add the new one
$currency = new Currency($AUTH->data['instance']['instances_config_currency']);
$oldAmount = (new Money($existing['payments_amount'], $currency))->multiply($existing['payments_quantity']);
$newAmount = (new Money($data['payments_amount'], $currency))->multiply($data['payments_quantity']);
$projectFinanceCacher->adjustPayment($existing['payments_type'], $oldAmount, true);
$projectFinanceCacher->adjustPayment($existing['payments_type'], $newAmount, false);

$bCMS->auditLog("UPDATE", "payments", $existing['payments_id'], $AUTH->data['users_userid'], null, $existing['projects_id']);

if ($projectFinanceCacher->save()) finish(true);
else finish(false, ["message" => "Finance Cacher Save failed"]);

/** @OA\Post(
 *     path="/projects/updatePayment.php", 
 *     summary="Update Payment", 
 *     description="Edit a project payment. Fields that are left out keep their current value; its type and project can't be changed  
Requires Instance Permission PROJECTS:PROJECT_PAYMENTS:EDIT
", 
 *     operationId="updatePayment", 
 *     tags={"projects"}, 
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
 *             ),
 *         ),
 *     ), 
 *     @OA\Response(
 *         response="404", 
 *         description="Permission Error",
 *     ), 
 *     @OA\Parameter(
 *         name="formData",
 *         in="query",
 *         description="Form Data",
 *         required="true", 
 *         @OA\Schema(
 *             type="object", 
 *             @OA\Property(
 *                 property="payments_id", 
 *                 type="number", 
 *                 description="Payment ID",
 *             ),
 *             @OA\Property(
 *                 property="payments_date", 
 *                 type="string", 
 *                 description="Payment Date",
 *             ),
 *             @OA\Property(
 *                 property="payments_reference", 
 *                 type="string", 
 *                 description="Payment Reference",
 *             ),
 *             @OA\Property(
 *                 property="payments_method", 
 *                 type="string", 
 *                 description="Payment Method",
 *             ),
 *             @OA\Property(
 *                 property="payments_quantity", 
 *                 type="number", 
 *                 description="Payment Quantity",
 *             ),
 *             @OA\Property(
 *                 property="payments_supplier", 
 *                 type="string", 
 *                 description="Payment Supplier",
 *             ),
 *             @OA\Property(
 *                 property="payments_comment", 
 *                 type="string", 
 *                 description="Payment Notes",
 *             ),
 *             @OA\Property(
 *                 property="payments_amount", 
 *                 type="string", 
 *                 description="Payment Amount",
 *             ),
 *         ),
 *     ), 
 * )
 */

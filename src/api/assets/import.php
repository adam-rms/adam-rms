<?php
require_once __DIR__ . '/../apiHeadSecure.php';

use Money\Currency;
use Money\Money;
use Money\Currencies\ISOCurrencies;
use Money\Parser\DecimalMoneyParser;

if (!$AUTH->instancePermissionCheck("ASSETS:IMPORT")) finish(false, ["code" => "AUTH-ERROR", "message" => "No auth for action"]);

$instances_id = $AUTH->data['instance']['instances_id'];

//Expected list of headers for the CSV file
$CSVHEADERS = ["assetTypes_name","assetTypes_description","assetTypes_productLink","assetTypes_mass","assetTypes_dayRate","assetTypes_weekRate","assetTypes_value","assetCategories_name","manufacturers_name","assets_tag","assets_notes","assets_storageLocation","assets_dayRate","assets_WeekRate","assets_value","assets_mass","assetType_definableFieldsName_1","assetType_definableFieldsName_2","assetType_definableFieldsName_3","assetType_definableFieldsName_4","assetType_definableFieldsName_5","assetType_definableFieldsName_6","assetType_definableFieldsName_7","assetType_definableFieldsName_8","assetType_definableFieldsName_9","assetType_definableFieldsName_10","asset_definableFields_1","asset_definableFields_2","asset_definableFields_3","asset_definableFields_4","asset_definableFields_5","asset_definableFields_6","asset_definableFields_7","asset_definableFields_8","asset_definableFields_9","asset_definableFields_10"];

$createdAssetTypes = [];
$successfulAssets = [];
$failedAssets = [];

//Validate file is what we expect
// Undefined or Multiple Files
if (!isset($_FILES['csvFile']['error']) || is_array($_FILES['csvFile']['error'])) finish(false, ["code" => "FILE-ERROR", "message" => "Invalid file parameters"]);

// Check upload error value value.
switch ($_FILES['csvFile']['error']) {
    case UPLOAD_ERR_OK:
        break;
    case UPLOAD_ERR_NO_FILE:
        finish(false, ["code" => "FILE-ERROR", "message" => "No file uploaded"]);
    case UPLOAD_ERR_INI_SIZE:
    case UPLOAD_ERR_FORM_SIZE:
        finish(false, ["code" => "FILE-ERROR", "message" => "Exceeded filesize limit"]);
    default:
        finish(false, ["code" => "FILE-ERROR", "message" => "Unknown errors"]);
}
//Check the file is a CSV or an excel file - excel doesn't save csvs correctly
if ($_FILES['csvFile']['type'] != "text/csv" && $_FILES['csvFile']['type'] != "application/vnd.ms-excel") finish(false, ["code" => "FILE-ERROR", "message" => "File is not a CSV"]);
//Check the file is not empty
if ($_FILES['csvFile']['size'] == 0) finish(false, ["code" => "FILE-ERROR", "message" => "File is empty"]);

//File is probably ok, lets try and read it
$csv = array_map('str_getcsv', file($_FILES['csvFile']['tmp_name']));
//Check the file has the correct headers
if ($csv[0] != $CSVHEADERS) finish(false, ["code" => "FILE-ERROR", "message" => "File does not have the correct headers"]);

//Get the instance currency
$DBLIB->where("instances.instances_id", $instances_id);
$DBLIB->where("instances.instances_deleted", 0);
$instance = $DBLIB->getOne("instances", ["instances.instances_id", "instances.instances_name", "instances.instances_config_currency"]);
if (!$instance) finish(false, ["code" => "INSTANCE-ERROR", "message" => "Instance not found"]);

// Function to remove issues with dollar signs and other non-numeric characters from numeric strings
function sanitizeNumericString(string $input): string
{
    $output = (string) '';
    $length = strlen($input);
    for ($i = 0; $i < $length; $i++) {
        $char = $input[$i];
        if (ctype_digit($char) || $char === '.') {
            $output .= (string) $char;
        }
    }
    return $output;
}

function formatMoney(float $value): string
{
    global $instance;
    $currencies = new ISOCurrencies();
    $moneyParser = new DecimalMoneyParser($currencies);
    return $moneyParser->parse((string) $value, new Currency($instance['instances_config_currency']))->getAmount();
}

//Loop through the CSV file and import each row
//From this point, finish() is not used to return errors, instead the script will 
// The asset limit a server administrator may have set (0 is unlimited): read it once, rather than counting the whole inventory for every row
$DBLIB->where("instances_id", $instances_id);
$assetLimit = intval($DBLIB->getValue("instances", "instances_assetLimit"));
if ($assetLimit > 0) {
    $DBLIB->where("instances_id", $instances_id);
    $DBLIB->where("assets_deleted", 0);
    $assetsRemaining = $assetLimit - intval($DBLIB->getValue("assets", "COUNT(assets_id)"));
}
// continue and return a list of successfully added and failed assets
for ($i = 1; $i < count($csv); $i++) {
    releaseNewTagLock($instances_id); //The last row is finished with, so let anyone else adding assets go in between rows
    $row = $csv[$i];

    // Strip slashes, trim, and ensure UTF-8 encoding for each value in the row.
    // CSV files from Windows applications are commonly saved as Windows-1252; if a value is
    // not valid UTF-8 it is converted from Windows-1252 (which is a superset of ISO-8859-1).
    array_walk($row, function(&$value, $key) {
        global $bCMS;
        $value = stripslashes($value);
        $value = trim($value);
        if (!mb_check_encoding($value, 'UTF-8')) {
            $value = mb_convert_encoding($value, 'UTF-8', 'Windows-1252');
        }
    });

    //Check if asset with given tag already exists
    if (isset($row[9]) and $row[9] != null){
        $DBLIB->where("assets_tag", $row[9]);
        $DBLIB->where("assets.instances_id", $instances_id);
        $DBLIB->where("assets.assets_deleted", 0);
        $asset = $DBLIB->getOne("assets", ["assets.assets_id"]);
        if ($asset) {
            //Don't override existing information
            array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => "Asset with tag " . $row[9] . " already exists"]);
            continue; 
        }
    } else {
        $row[9] = generateNewTag($instances_id);
        if ($row[9] === false) {
            array_push($failedAssets, ["row" => $i, "tag" => null, "reason" => ASSET_TAG_GENERATION_FAILED_MESSAGE]);
            continue;
        }
    }

    if ($assetLimit > 0 and $assetsRemaining <= 0) {
        array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => $bCMS->instanceLimitReachedMessage($instances_id, "asset")]);
        continue;
    }
    
    //Asset Type
    if (!isset($row[0]) or $row[0] == null) {
        array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => "Asset Type not specified"]);
        continue;
    }
    $DBLIB->where("assetTypes_name", $row[0]);
    $DBLIB->where("(assetTypes.instances_id = ? or assetTypes.instances_id IS NULL)", [$instances_id]);
    $assetType = $DBLIB->getOne("assetTypes", ["assetTypes.assetTypes_id"]);

    if(!$assetType){
        //Create new asset type
        //Manufacturer
        if($row[8] == "") $row[8] = "Unknown/Generic"; //Use the generic manufacturer if none specified
        $DBLIB->where("manufacturers_name", $row[8]);
        $DBLIB->where("(manufacturers.instances_id = ? or manufacturers.instances_id IS NULL)", [$instances_id]);
        $manufacturer = $DBLIB->getOne("manufacturers", ["manufacturers.manufacturers_id"]);
        if (!$manufacturer) {
            $manufacturer = [
                "manufacturers_name" => $row[8],
                "instances_id" => $instances_id
            ];
            $manufacturer['manufacturers_id'] = $DBLIB->insert("manufacturers", $manufacturer);
        }
        
        //Asset Category - supports "Group - Category" format to disambiguate duplicate names
        $categoryInput = $row[7];
        $assetCategory = null;
        if (strpos($categoryInput, ' - ') !== false) {
            // Split on the first occurrence of ' - ' to get group and category names
            [$groupName, $categoryName] = explode(' - ', $categoryInput, 2);
            if ($groupName !== '' && $categoryName !== '') {
                $DBLIB->where("assetCategories_name", $categoryName);
                $DBLIB->where("(assetCategories.instances_id = ? or assetCategories.instances_id IS NULL)", [$instances_id]);
                $DBLIB->where("assetCategories.assetCategories_deleted", 0);
                $DBLIB->join("assetCategoriesGroups", "assetCategoriesGroups.assetCategoriesGroups_id=assetCategories.assetCategoriesGroups_id", "LEFT");
                $DBLIB->where("assetCategoriesGroups.assetCategoriesGroups_name", $groupName);
                $DBLIB->where("assetCategoriesGroups.assetCategoriesGroups_deleted", 0);
                $DBLIB->where("(assetCategoriesGroups.instances_id IS NULL OR assetCategoriesGroups.instances_id = ?)", [$instances_id]);
                $assetCategory = $DBLIB->getOne("assetCategories", ["assetCategories.assetCategories_id"]);
            }
        }
        if (!$assetCategory) {
            // Fall back to plain category name lookup (also handles categories whose name contains ' - ')
            $DBLIB->where("assetCategories_name", $categoryInput);
            $DBLIB->where("(assetCategories.instances_id = ? or assetCategories.instances_id IS NULL)", [$instances_id]);
            $DBLIB->where("assetCategories.assetCategories_deleted", 0);
            $assetCategory = $DBLIB->getOne("assetCategories", ["assetCategories.assetCategories_id"]);
        }
        if (!$assetCategory) {
            //Asset Category not found
            //This is the one thing we can't just create with data from the CSV
            array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => "Asset Category '" . $categoryInput . "' not found. If multiple categories share this name, use 'Group - Category' format to disambiguate."]);
            continue;
        }

        //Map definable fields
        $definableFields = "";
        for ($j = 17; $j < 27; $j++) {
            $definableFields .= $row[$j] . ",";
        }
        $definableFields = rtrim($definableFields, ",");

         
        //Actually create new asset type
        $assetType = [
            "assetTypes_name" => $row[0],
            "assetCategories_id" => $assetCategory['assetCategories_id'],
            "manufacturers_id" => $manufacturer['manufacturers_id'],
            "instances_id" => $instances_id,
            "assetTypes_description" => $row[1],
            "assetTypes_productLink" => $row[2],
            "assetTypes_definableFields" => $definableFields,
            "assetTypes_mass" => floatval(sanitizeNumericString($row[3])),
            "assetTypes_inserted" => date('Y-m-d H:i:s'),
            "assetTypes_dayRate" => formatMoney(floatval(sanitizeNumericString($row[4]))),
            "assetTypes_weekRate" => formatMoney(floatval(sanitizeNumericString($row[5]))),
            "assetTypes_value" => formatMoney(floatval(sanitizeNumericString($row[6]))),
        ];
        try {
            $assetType['assetTypes_id'] = $DBLIB->insert("assetTypes", $assetType);
        } catch (Exception $e) {
            array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => "Database error creating Asset Type: " . $e->getMessage()]);
            continue;
        }
        if ($assetType['assetTypes_id']) array_push($createdAssetTypes, $assetType);
        else {
            array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => "Error creating Asset Type"]);
            continue;
        }

    }

    //Asset
    $asset = [
        "assets_tag" => $row[9],
        "assetTypes_id" => $assetType['assetTypes_id'],
        "assets_notes" => $row[10],
        "instances_id" => $instances_id,
        "asset_definableFields_1" => $row[26],
        "asset_definableFields_2" => $row[27],
        "asset_definableFields_3" => $row[28],
        "asset_definableFields_4" => $row[29],
        "asset_definableFields_5" => $row[30],
        "asset_definableFields_6" => $row[31],
        "asset_definableFields_7" => $row[32],
        "asset_definableFields_8" => $row[33],
        "asset_definableFields_9" => $row[34],
        "asset_definableFields_10" => $row[35],
        "assets_dayRate" => $row[12] != "" ? formatMoney(floatval(sanitizeNumericString($row[12]))) : null,
        "assets_weekRate" => $row[13] != "" ? formatMoney(floatval(sanitizeNumericString($row[13]))) : null,
        "assets_value" => $row[14] != "" ? formatMoney(floatval(sanitizeNumericString($row[14]))) : null,
        "assets_mass" => $row[15] != "" ? floatval(sanitizeNumericString($row[15])) : null,
    ];

    try {
        $asset['assets_id'] = $DBLIB->insert("assets", $asset);
        $asset['row'] = $i; //Add Row ID to asset array for logging output
        if ($asset['assets_id']) {
            array_push($successfulAssets, $asset);
            if ($assetLimit > 0) $assetsRemaining--;
        } else array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => "Unknown error"]);
    } catch (Exception $e) {
        $asset['row'] = $i; //Add Row ID to asset array for logging output
        array_push($failedAssets, ["row" => $i, "tag" => $row[9], "reason" => "Database error: " . $e->getMessage()]);
    }
}

return finish(true, null, ["createdTypes" => $createdAssetTypes,"successfulAssets" => $successfulAssets, "failedAssets" => $failedAssets]);

/**
 *  @OA\Post(
 *      path="/assets/import.php",
 *      summary="Bulk Asset Import",
 *      description="Bulk import assets, using templated csv",
 *      operationId="assetImport",
 *      @OA\Response(
 *          response="200",
 *          description="Success",
 *          @OA\MediaType(
 *             mediaType="application/json", 
 *             @OA\Schema(ref="#/components/schemas/SimpleResponse"),
 *         ),
 *      ),
 *      @OA\Parameter(
 *          name="csvFile",
 *          in="files",
 *          description="CSV File with assets to import",
 *          required="true",
 *      ),
 *  )
 */

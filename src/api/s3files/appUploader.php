<?php
//Uploads a file through the server, to whichever storage driver is configured. Used by the app, and by the browser uploader (assets/templates/uppy.twig) with the Local driver. Very similar code in uploader for PDF invoices from projects
require_once __DIR__ . '/../apiHeadSecure.php';
if ($CONFIG['FILES_ENABLED'] !== "Enabled") {
    finish(false, ["code" => null, "message" => "File uploads are disabled"]);
}
//PHP drops the whole request body when it's over post_max_size, so say the file was too large rather than that its record wasn't found
if (empty($_FILES) and (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0 and !isset($_POST['typeid'])) finish(false, ["code" => null, "message" => "The file is too large to upload"]);
if (!$bCMS->s3SubTypeIsInInstance($_POST['typeid'] ?? null, $_POST['subtype'] ?? null)) finish(false, ["code" => null, "message" => "Record not found"]);

$DBLIB->where("instances_id", $AUTH->data['instance']['instances_id']);
$storageCapacity = $DBLIB->getvalue("instances", "instances_storageLimit");
$storageUsed = $bCMS->s3StorageUsed($AUTH->data['instance']['instances_id']);
if ($storageCapacity > 0 and $storageCapacity < $storageUsed) {
    finish(false, ["code" => null, "message" => "Storage limit reached"]);
}

if (!isset($_FILES['file']) or !is_string($_FILES['file']['tmp_name'] ?? null) or $_FILES['file']['error'] !== UPLOAD_ERR_OK or !is_uploaded_file($_FILES['file']['tmp_name'])) finish(false, ["code" => null, "message" => "No file was uploaded, or it was too large"]);

$originalName = (isset($_POST['filename']) and is_string($_POST['filename']) and $_POST['filename'] !== "") ? $_POST['filename'] : $_FILES['file']['name'];
//The name the file is stored under is made here, not taken from the request, so it can't point anywhere else
$extension = substr(preg_replace('/[^a-z0-9]/', '', strtolower(pathinfo($originalName, PATHINFO_EXTENSION))), 0, 10);
if ($extension === "") $extension = "bin";
$typeName = preg_replace('/[^A-Za-z0-9_\-]/', '', (string) ($_POST['typename'] ?? ""));
if ($typeName === "") $typeName = "FILES";
$path = "uploads/" . $typeName;
$filename = time() . "-" . random_int(1000000000, 9999999999);

$storage = FileStorage::configured();
if (!$storage->put($path . "/" . $filename . "." . $extension, $_FILES['file']['tmp_name'], LocalFileStorage::mimeType($extension))) finish(false, ["code" => null, "message" => "Could not store the file"]);

$fileData = [
    "s3files_extension" => $extension,
    "s3files_path" => $path,
    "s3files_storage" => $storage->name(),
    "s3files_meta_size" => $_FILES['file']['size'],
    "s3files_meta_type" => $_POST['typeid'],
    "s3files_meta_subType" => is_numeric($_POST['subtype'] ?? null) ? $bCMS->sanitizeString($_POST['subtype']) : null,
    "users_userid" => $AUTH->data['users_userid'],
    "s3files_original_name" => $bCMS->sanitizeString($originalName),
    "s3files_filename" => $filename,
    "s3files_name" => pathinfo($bCMS->sanitizeString($originalName), PATHINFO_FILENAME),
    "s3files_meta_public" => filter_var($_POST['public'] ?? false, FILTER_VALIDATE_BOOLEAN) ? 1 : 0, //"false" from an app is not public
    "instances_id" => $AUTH->data['instance']['instances_id']
];
$id = $DBLIB->insert("s3files", $fileData);
if (!$id) finish(false, ["code" => null, "message" => "Error"]);
else finish(true, null, ["id" => $id, "resize" => false, "url" => $CONFIG['ROOTURL'] . '/api/file/?f=' . $id]);

/** @OA\Post(
 *     path="/s3files/appUploader.php", 
 *     summary="App Uploader", 
 *     description="Upload a file through the server, which stores it with the configured storage driver (S3 or Local). Browsers use this for uploads when the Local driver is in use.
", 
 *     operationId="appUploader", 
 *     tags={"s3files"}, 
 *     @OA\Response(
 *         response="200", 
 *         description="Success",
 *     ), 
 *     @OA\Parameter(
 *         name="filename",
 *         in="query",
 *         description="File Name",
 *         required="true", 
 *         @OA\Schema(
 *             type="string"), 
 *         ), 
 *     @OA\Parameter(
 *         name="typename",
 *         in="query",
 *         description="File Type",
 *         required="true", 
 *         @OA\Schema(
 *             type="string"), 
 *         ), 
 *     @OA\Parameter(
 *         name="typeid",
 *         in="query",
 *         description="File Type ID",
 *         required="true", 
 *         @OA\Schema(
 *             type="number"), 
 *         ), 
 *     @OA\Parameter(
 *         name="subtype",
 *         in="query",
 *         description="File Subtype",
 *         required="false", 
 *         @OA\Schema(
 *             type="number"), 
 *         ), 
 *     @OA\Parameter(
 *         name="public",
 *         in="query",
 *         description="Public File",
 *         required="true", 
 *         @OA\Schema(
 *             type="boolean"), 
 *         ), 
 *     @OA\Parameter(
 *         name="file",
 *         in="files",
 *         description="File",
 *         required="true", 
 *         ), 
 * )
 */
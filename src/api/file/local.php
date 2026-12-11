<?php
require_once __DIR__ . '/../apiHead.php';
session_write_close(); //Nothing here reads or changes the session, so let go of its lock now - otherwise the browser's other requests (the rest of a page's images, its API calls) wait until this file has finished being sent
/*
 * Serves a file kept by the Local storage driver (see FileStorage).
 *
 * Links to this come from bCMS::s3URL (usually through api/file/index.php), which checks the user may see the file and
 * signs the link. Like an S3 presigned URL, a link works for whoever has it until it expires, so this doesn't need a
 * session, and images in emails and generated PDFs load.
 *  Parameters
 *      f (required) - the file id
 *      expires (required) - unix time the link stops working
 *      d (required) - 1 to download the file, 0 to show it in the browser
 *      signature (required) - LocalFileStorage::signature of the above
 */
function localFileError($status)
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    die($status == 403 ? "This link has expired or is not valid" : "File not found");
}

foreach (["f", "expires", "d", "signature"] as $parameter) {
    if (!isset($_POST[$parameter]) or !is_string($_POST[$parameter])) localFileError(404);
}
if (!LocalFileStorage::signatureIsValid($_POST['f'], $_POST['expires'], $_POST['d'], $_POST['signature'])) localFileError(403);
if ((int) $_POST['expires'] < time()) localFileError(403);

$DBLIB->where("s3files_id", (int) $_POST['f']);
$DBLIB->where("s3files_storage", "Local");
$DBLIB->where("(s3files_meta_deleteOn >= '" . date("Y-m-d H:i:s") . "' OR s3files_meta_deleteOn IS NULL)"); //Links made before a file was deleted stop working
$DBLIB->where("s3files_meta_physicallyStored", 1);
$file = $DBLIB->getOne("s3files", ["s3files_id", "s3files_path", "s3files_filename", "s3files_extension", "s3files_name", "s3files_storage"]);
if (!$file) localFileError(404);

$path = (new LocalFileStorage())->path(FileStorage::key($file));
if (!$path or !is_file($path) or !is_readable($path)) localFileError(404);

$mimeType = LocalFileStorage::mimeType($file['s3files_extension']);
$inline = ($_POST['d'] != "1" && in_array($mimeType, LocalFileStorage::INLINE_TYPES));
$downloadName = preg_replace('/[^A-Za-z0-9 _\-]/', '_', $file['s3files_name']) . '.' . preg_replace('/[^A-Za-z0-9]/', '', $file['s3files_extension']);

header_remove("Pragma");
header_remove("Expires");
header("Content-Type: " . $mimeType);
header("Content-Disposition: " . ($inline ? "inline" : "attachment") . '; filename="' . $downloadName . '"');
header("X-Content-Type-Options: nosniff");
//Files are served from AdamRMS's own domain, so stop any script in them (an SVG or HTML file) from running there. Chrome won't show PDFs in a sandbox, and PDFs can't reach the page anyway.
if ($mimeType !== "application/pdf") header("Content-Security-Policy: default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
//Cached only briefly, so a file that has been deleted stops being shown soon after even where a long-lived link was used
header("Cache-Control: private, max-age=" . max(0, min(300, (int) $_POST['expires'] - time())));
header("Accept-Ranges: bytes");

// Support a single byte range, which browsers need to play and seek through audio and video
$size = filesize($path);
$start = 0;
$end = $size - 1;
if (isset($_SERVER['HTTP_RANGE']) and preg_match('/^bytes=(\d*)-(\d*)$/', trim($_SERVER['HTTP_RANGE']), $range) and ($range[1] !== "" or $range[2] !== "")) {
    if ($range[1] === "") $start = max(0, $size - (int) $range[2]); //The last n bytes
    else {
        $start = (int) $range[1];
        if ($range[2] !== "") $end = min((int) $range[2], $size - 1);
    }
    if ($start > $end or $start >= $size) {
        http_response_code(416);
        header("Content-Range: bytes */" . $size);
        header("Content-Length: 0");
        exit;
    }
    http_response_code(206);
    header("Content-Range: bytes " . $start . "-" . $end . "/" . $size);
}
header("Content-Length: " . ($end - $start + 1));
if ($_SERVER['REQUEST_METHOD'] === "HEAD") exit;

while (ob_get_level() > 0) ob_end_clean();
$handle = fopen($path, "rb");
if ($start > 0) fseek($handle, $start);
$remaining = $end - $start + 1;
while ($remaining > 0 and !feof($handle)) {
    $chunk = fread($handle, min(65536, $remaining));
    if ($chunk === false or $chunk === "") break;
    echo $chunk;
    flush();
    $remaining -= strlen($chunk);
}
fclose($handle);
exit;

/** @OA\Get(
 *     path="/file/local.php",
 *     summary="Download a locally stored file",
 *     description="Serves a file kept by the Local storage driver. Links are signed and expire, and come from /file/index.php rather than being built by clients.
",
 *     operationId="getLocalFile",
 *     tags={"file_uploads"},
 *     @OA\Response(
 *         response="200",
 *         description="The file",
 *     ),
 *     @OA\Response(
 *         response="206",
 *         description="Part of the file, when a Range header was sent",
 *     ),
 *     @OA\Response(
 *         response="403",
 *         description="The link has expired or its signature is wrong",
 *     ),
 *     @OA\Response(
 *         response="404",
 *         description="The file does not exist, has been deleted, or is not stored locally",
 *     ),
 *     @OA\Parameter(
 *         name="f",
 *         in="query",
 *         description="The file id",
 *         required="true",
 *         @OA\Schema(
 *             type="integer"),
 *         ),
 *     @OA\Parameter(
 *         name="expires",
 *         in="query",
 *         description="Unix time the link expires",
 *         required="true",
 *         @OA\Schema(
 *             type="integer"),
 *         ),
 *     @OA\Parameter(
 *         name="d",
 *         in="query",
 *         description="1 to download the file, 0 to show it in the browser",
 *         required="true",
 *         @OA\Schema(
 *             type="integer"),
 *         ),
 *     @OA\Parameter(
 *         name="signature",
 *         in="query",
 *         description="The link's signature",
 *         required="true",
 *         @OA\Schema(
 *             type="string"),
 *         ),
 * )
 */

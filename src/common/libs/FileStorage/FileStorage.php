<?php

/**
 * Where uploaded files are kept.
 *
 * Files are stored either in an S3-compatible bucket ("S3") or in a folder on the server ("Local"), chosen with the
 * FILES_STORAGE_DRIVER config value. Each file records the driver that holds it in s3files_storage, so changing the
 * setting only affects new uploads: older files are still read from where they were put. bin/file-storage.php moves
 * existing files from one driver to the other.
 *
 * A file's key is "{s3files_path}/{s3files_filename}.{s3files_extension}" with either driver, so a bucket and a
 * local folder are laid out the same way, and a bucket's contents can be copied into the folder as they are.
 *
 * @see https://open-source.adam-rms.com/docs/v1/hosting/s3-storage
 */
abstract class FileStorage
{
  const DRIVERS = ["S3", "Local"];

  /** The driver new uploads go to */
  public static function configured(): FileStorage
  {
    global $CONFIGCLASS;
    return self::driver($CONFIGCLASS->get('FILES_STORAGE_DRIVER'));
  }

  public static function driver($name): FileStorage
  {
    //Config from environment variables isn't validated, so "local" or " Local" mean Local too
    if (is_string($name) and strcasecmp(trim($name), "Local") === 0) return new LocalFileStorage();
    return new S3FileStorage(); //S3 is the default, and holds every file uploaded before there was a choice
  }

  /** The driver that holds a file (an s3files row) */
  public static function forFile(array $file): FileStorage
  {
    return self::driver($file['s3files_storage'] ?? "S3");
  }

  /** Where a file (an s3files row) is kept, relative to the bucket or the storage folder */
  public static function key(array $file): string
  {
    return $file['s3files_path'] . "/" . $file['s3files_filename'] . '.' . $file['s3files_extension'];
  }

  /** The value stored in s3files_storage for files this driver holds */
  abstract public function name(): string;

  /** Stores the file at $sourceFile (a path on the server) under $key, replacing anything already there */
  abstract public function put(string $key, string $sourceFile, ?string $contentType = null): bool;

  /** The file's contents, or false if it can't be read */
  abstract public function get(string $key): string|false;

  /** Saves the file to $destinationFile (a path on the server) */
  abstract public function download(string $key, string $destinationFile): bool;

  abstract public function exists(string $key): bool;

  abstract public function delete(string $key): bool;

  /**
   * A link the user's browser can fetch the file from, which works for anyone who has it until $expiry (a strtotime()
   * string such as "+10 minutes"). Callers must check the user may see the file first: see bCMS::s3URL.
   *
   * @param bool $withDisposition Whether to ask for a Content-Disposition header, which some image proxies can't handle
   */
  abstract public function url(array $file, bool $forceDownload, string $expiry, bool $withDisposition = true): string|false;
}

class S3FileStorage extends FileStorage
{
  public function name(): string
  {
    return "S3";
  }

  /**
   * Browsers and the server may need to reach the bucket at different addresses (in Docker the server often reaches
   * MinIO by its container name), so links handed to browsers are signed for the browser endpoint, and everything the
   * server does itself goes to the server endpoint.
   */
  protected function client(bool $forBrowser): Aws\S3\S3Client
  {
    global $CONFIGCLASS;
    return new Aws\S3\S3Client([
      'version' => 'latest',
      'region' => $CONFIGCLASS->get('AWS_S3_REGION'),
      'endpoint' => $CONFIGCLASS->get($forBrowser ? 'AWS_S3_BROWSER_ENDPOINT' : 'AWS_S3_SERVER_ENDPOINT'),
      'use_path_style_endpoint' => $CONFIGCLASS->get('AWS_S3_ENDPOINT_PATHSTYLE') === 'Enabled',
      'credentials' => array(
        'key' => $CONFIGCLASS->get('AWS_S3_KEY'),
        'secret' => $CONFIGCLASS->get('AWS_S3_SECRET'),
      )
    ]);
  }

  protected function bucket(): string
  {
    global $CONFIGCLASS;
    return (string) $CONFIGCLASS->get('AWS_S3_BUCKET');
  }

  public function put(string $key, string $sourceFile, ?string $contentType = null): bool
  {
    $parameters = [
      'Bucket' => $this->bucket(),
      'Key' => $key,
      'SourceFile' => $sourceFile,
    ];
    if ($contentType) $parameters['ContentType'] = $contentType;
    try {
      $result = $this->client(false)->putObject($parameters);
    } catch (Aws\Exception\AwsException $e) {
      return false;
    }
    return $result['@metadata']['statusCode'] === 200;
  }

  public function get(string $key): string|false
  {
    try {
      $result = $this->client(false)->getObject(['Bucket' => $this->bucket(), 'Key' => $key]);
    } catch (Aws\Exception\AwsException $e) {
      return false;
    }
    return (string) $result['Body'];
  }

  public function download(string $key, string $destinationFile): bool
  {
    try {
      $this->client(false)->getObject(['Bucket' => $this->bucket(), 'Key' => $key, 'SaveAs' => $destinationFile]);
    } catch (Aws\Exception\AwsException $e) {
      return false;
    }
    return is_file($destinationFile);
  }

  public function exists(string $key): bool
  {
    try {
      return $this->client(false)->doesObjectExist($this->bucket(), $key);
    } catch (Aws\Exception\AwsException $e) {
      return false;
    }
  }

  public function delete(string $key): bool
  {
    try {
      $this->client(false)->deleteObject(['Bucket' => $this->bucket(), 'Key' => $key]);
    } catch (Aws\Exception\AwsException $e) {
      return false;
    }
    return true;
  }

  public function url(array $file, bool $forceDownload, string $expiry, bool $withDisposition = true): string|false
  {
    global $CONFIGCLASS;
    if ($CONFIGCLASS->get('AWS_CLOUDFRONT_ENABLED') === 'Enabled') {
      // Create a CloudFront Client to sign the string
      $CloudFrontClient = new Aws\CloudFront\CloudFrontClient([
        'profile' => 'default',
        'version' => '2014-11-06',
        'region' => 'us-east-2'
      ]);

      $cloudFrontUrl = $CONFIGCLASS->get("AWS_CLOUDFRONT_ENDPOINT") . "/" . self::key($file);
      if ($withDisposition) {
        $cloudFrontUrl .= "?response-content-disposition=" . rawurlencode(
          ($forceDownload ? 'attachment' : 'inline') . '; filename=' . utf8_encode(preg_replace('/[^A-Za-z0-9 _\-]/', '_', $file['s3files_name']) . '.' . $file['s3files_extension'])
        );
      }

      return $CloudFrontClient->getSignedUrl([
        'url' => $cloudFrontUrl,
        'expires' => strtotime($expiry),
        'private_key' => str_replace(["BEGIN\nRSA\nPRIVATE\nKEY", "END\nRSA\nPRIVATE\nKEY"], ["BEGIN RSA PRIVATE KEY", "END RSA PRIVATE KEY"], str_replace(" ", "\n", $CONFIGCLASS->get('AWS_CLOUDFRONT_PRIVATEKEY'))),
        'key_pair_id' => $CONFIGCLASS->get('AWS_CLOUDFRONT_KEYPAIRID')
      ]);
    } else {
      //Download direct from S3
      $s3Client = $this->client(true);
      $parameters = [
        'Bucket' => $this->bucket(),
        'Key' => self::key($file),
      ];
      if ($withDisposition) {
        $parameters['ResponseContentDisposition'] = ($forceDownload ? 'attachment' : 'inline') . '; filename="' . preg_replace('/[^A-Za-z0-9 _\-]/', '_', $file['s3files_name']) . '.' . $file['s3files_extension'] . '"';
      }

      $cmd = $s3Client->getCommand('GetObject', $parameters);
      $request = $s3Client->createPresignedRequest($cmd, $expiry);
      return (string)$request->getUri();
    }
  }
}

/**
 * Keeps files in a folder on the server (FILES_LOCAL_PATH), which should not be inside the web root: files are only
 * served through api/file/local.php, which checks the signature on the link that bCMS::s3URL made.
 */
class LocalFileStorage extends FileStorage
{
  /** Links last at most this long, as S3's presigned URLs do */
  const MAX_LINK_SECONDS = 604800;

  /** Shown in the browser rather than downloaded, unless a download is asked for. Anything else is always downloaded. */
  const INLINE_TYPES = [
    "image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/bmp", "image/svg+xml", "image/x-icon", "image/heic", "image/heif", "image/tiff",
    "application/pdf", "text/plain", "audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4", "video/mp4", "video/webm", "video/ogg", "video/quicktime",
  ];

  const MIME_TYPES = [
    "jpg" => "image/jpeg", "jpeg" => "image/jpeg", "jfif" => "image/jpeg", "png" => "image/png", "gif" => "image/gif", "webp" => "image/webp",
    "avif" => "image/avif", "bmp" => "image/bmp", "svg" => "image/svg+xml", "ico" => "image/x-icon", "heic" => "image/heic", "heif" => "image/heif",
    "tif" => "image/tiff", "tiff" => "image/tiff",
    "pdf" => "application/pdf", "txt" => "text/plain", "csv" => "text/csv", "json" => "application/json", "xml" => "application/xml",
    "htm" => "text/html", "html" => "text/html", "zip" => "application/zip",
    "doc" => "application/msword", "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xls" => "application/vnd.ms-excel", "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "ppt" => "application/vnd.ms-powerpoint", "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "odt" => "application/vnd.oasis.opendocument.text", "ods" => "application/vnd.oasis.opendocument.spreadsheet",
    "mp3" => "audio/mpeg", "wav" => "audio/wav", "ogg" => "audio/ogg", "m4a" => "audio/mp4",
    "mp4" => "video/mp4", "webm" => "video/webm", "ogv" => "video/ogg", "mov" => "video/quicktime",
  ];

  public function name(): string
  {
    return "Local";
  }

  /** The storage folder, or "" if it isn't an absolute path (one from an environment variable isn't validated, and a relative one would depend on the working directory) */
  public static function basePath(): string
  {
    global $CONFIGCLASS;
    $base = rtrim(trim((string) $CONFIGCLASS->get('FILES_LOCAL_PATH')), "/\\");
    if (!preg_match('#^(/|[A-Za-z]:[\\\\/])#', $base)) return "";
    return $base;
  }

  /**
   * Where the file with this key is (or would be) on disk, or false if the key could point outside the storage folder.
   * Keys are made by AdamRMS, but older ones came from the browser, so they're checked rather than trusted.
   */
  public function path(string $key): string|false
  {
    if (!preg_match('/^[A-Za-z0-9_\-\. \/]+$/', $key)) return false;
    foreach (explode("/", $key) as $segment) {
      if ($segment === "" or $segment === "." or $segment === "..") return false;
    }
    $base = self::basePath();
    if ($base === "") return false;
    return $base . "/" . $key;
  }

  public function put(string $key, string $sourceFile, ?string $contentType = null): bool
  {
    $path = $this->path($key);
    if (!$path or !is_file($sourceFile)) return false;
    $directory = dirname($path);
    if (!is_dir($directory) and !@mkdir($directory, 0775, true) and !is_dir($directory)) return false;
    //Write to a temporary file first, so a half-written file is never served
    $temporary = $directory . "/.upload-" . bin2hex(random_bytes(8));
    if (!@copy($sourceFile, $temporary)) {
      @unlink($temporary);
      return false;
    }
    if (!@rename($temporary, $path)) {
      @unlink($temporary);
      return false;
    }
    return true;
  }

  public function get(string $key): string|false
  {
    $path = $this->path($key);
    if (!$path or !is_file($path)) return false;
    return @file_get_contents($path);
  }

  public function download(string $key, string $destinationFile): bool
  {
    $path = $this->path($key);
    if (!$path or !is_file($path)) return false;
    return @copy($path, $destinationFile);
  }

  public function exists(string $key): bool
  {
    $path = $this->path($key);
    return $path and is_file($path);
  }

  public function delete(string $key): bool
  {
    $path = $this->path($key);
    if (!$path) return false;
    if (!is_file($path)) return true;
    return @unlink($path);
  }

  public function url(array $file, bool $forceDownload, string $expiry, bool $withDisposition = true): string|false
  {
    global $CONFIG;
    $expires = strtotime($expiry);
    if (!$expires) $expires = strtotime('+10 minutes');
    $expires = min($expires, time() + self::MAX_LINK_SECONDS);
    $download = $forceDownload ? 1 : 0;
    return $CONFIG['ROOTURL'] . "/api/file/local.php?" . http_build_query([
      "f" => $file['s3files_id'],
      "expires" => $expires,
      "d" => $download,
      "signature" => self::signature($file['s3files_id'], $expires, $download),
    ]);
  }

  /** Signs a link with a key derived from the installation's JWT key, so links can't be made or altered without it */
  public static function signature($fileId, $expires, $download): string
  {
    global $CONFIGCLASS;
    $key = hash('sha256', "AdamRMS local file storage|" . $CONFIGCLASS->get('AUTH_JWTKey'));
    return hash_hmac('sha256', implode("|", [(int) $fileId, (int) $expires, (int) $download]), $key);
  }

  public static function signatureIsValid($fileId, $expires, $download, $signature): bool
  {
    if (!is_numeric($fileId) or !is_numeric($expires) or !in_array($download, ["0", "1", 0, 1], true) or !is_string($signature)) return false;
    return hash_equals(self::signature($fileId, $expires, $download), $signature);
  }

  public static function mimeType(string $extension): string
  {
    return self::MIME_TYPES[strtolower($extension)] ?? "application/octet-stream";
  }
}

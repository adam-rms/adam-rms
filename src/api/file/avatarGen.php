<?php
$CSRF_EXEMPT = true; //Loaded as an image, and only reads
require_once __DIR__ . '/../apiHeadSecure.php';

if (!isset($_GET['users_userid']) or strlen($_GET['users_userid']) < 1) finish(false, ["message" => "Missing users_userid"]);
$DBLIB->where("users.users_deleted", 0);
$DBLIB->where("users.users_userid", $_GET['users_userid']);
$user = $DBLIB->getone("users", ["users_name1", "users_name2"]);
if (!$user) finish(false, ["message" => "User not found error"]);

/**
 * A square SVG of a name's initials on a background colour picked from the name, so a user keeps the same colour
 */
function initialsAvatarSvg(string $name, int $size = 96): string
{
    // The first letters of the first and last names; a single name gives its first two letters
    $cleanName = trim(trim(mb_strtoupper(trim($name)), '-'));
    $names = preg_split('/[ -]/', $cleanName);
    $initials = count($names) > 1 ? mb_substr($names[0], 0, 1) . mb_substr(end($names), 0, 1) : mb_substr($cleanName, 0, 2);

    // Background: a hue from the name, at 85% saturation and 60% lightness
    $hue = (crc32($name) % 360) / 60;
    $max = 0.94;
    $min = 0.26;
    $rising = $min + ($max - $min) * ($hue - floor($hue));
    $falling = $max - ($max - $min) * ($hue - floor($hue));
    $rgb = [[$max, $rising, $min], [$falling, $max, $min], [$min, $max, $rising], [$min, $falling, $max], [$rising, $min, $max], [$max, $min, $falling]][(int) floor($hue)];
    $background = vsprintf('#%02x%02x%02x', array_map(fn($channel) => (int) round($channel * 255), $rgb));

    // Black text on light backgrounds, white on dark ones
    $luminance = 0.2126 * pow(round($rgb[0] * 255) / 255, 2.2) + 0.7152 * pow(round($rgb[1] * 255) / 255, 2.2) + 0.0722 * pow(round($rgb[2] * 255) / 255, 2.2);
    $textColour = (int) (($luminance + 0.05) / 0.05) > 5 ? '#000000' : '#FFFFFF';

    return '<?xml version="1.0" encoding="utf-8"?><svg width="' . $size . '" height="' . $size . '" viewBox="0 0 ' . $size . ' ' . $size . '" xmlns="http://www.w3.org/2000/svg">'
        . '<rect x="0" y="0" width="' . $size . '" height="' . $size . '" style="fill: ' . $background . '" />'
        . '<text x="50%" y="50%" dy=".1em" fill="' . $textColour . '" font-size="' . ($size / 2) . '" text-anchor="middle" dominant-baseline="middle" style="font-family: Arial, Helvetica, sans-serif; line-height: 1">'
        . htmlspecialchars($initials) . '</text></svg>';
}

header('Content-Type: image/svg+xml');
die(initialsAvatarSvg($user['users_name1'] . " " . $user['users_name2']));

/** @OA\Get(
 *     path="/file/avatarGen.php", 
 *     summary="Generate user Avatar", 
 *     description="Generate a user avatar based on the Users' initials", 
 *     operationId="avatarGen", 
 *     tags={"file_uploads"}, 
 *     @OA\Response(
 *         response="200", 
 *         description="Success",
 *         @OA\MediaType(
 *             mediaType="image/svg+xml", 
 *             @OA\Schema( 
 *                 type="string", 
 *                 format="binary",
 *             ),
 *         ),
 *     ), 
 *     @OA\Parameter(
 *         name="users_userid",
 *         in="query",
 *         description="The userid id",
 *         required="true", 
 *         @OA\Schema(
 *             type="integer"), 
 *         ),
 * )
 */

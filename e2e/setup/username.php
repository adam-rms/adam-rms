<?php
// Test-only: prints, as JSON, the username $AUTH->generateUsername() picks for a new Google/Microsoft account.
//   php username.php <first name> <last name> <email>
// The OAuth pages can't be driven in the e2e suite (they need the real provider), so this calls the same method they do.
ob_start(); // head.php is written for web requests; keep anything it prints out of the JSON
require __DIR__ . '/../../src/common/head.php';
ob_end_clean();
echo json_encode($AUTH->generateUsername($argv[1], $argv[2], $argv[3]));

<?php
require_once __DIR__ . '/../common/headSecure.php';

/**
 * Tells the members of a business that AdamRMS has a new version, and how to move their business to it.
 * The dashboard links here from a banner (instances/instances_newVersionBanner.twig).
 */
$PAGEDATA['newVersionUrl'] = "https://adam-rms.com";

// What this user can do for each of their businesses: import it (see instances/migrate.php), and bring its subscription across
$PAGEDATA['businesses'] = [];
foreach ($AUTH->data['instances'] as $instance) {
    $PAGEDATA['businesses'][] = [
        "name" => $instance['instances_name'],
        "canMigrate" => in_array("BUSINESS:MIGRATE", $instance['permissions']),
        "billingContact" => $instance['instances_billingUser'] == $AUTH->data['users_userid'],
    ];
}

$PAGEDATA['pageConfig'] = ["TITLE" => "AdamRMS has a new version", "BREADCRUMB" => false];
echo $TWIG->render('instances/instances_newVersion.twig', $PAGEDATA);

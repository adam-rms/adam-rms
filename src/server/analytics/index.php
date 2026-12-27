<?php
require_once __DIR__ . '/../../common/headSecure.php';

$PAGEDATA['pageConfig'] = ["TITLE" => "Analytics", "BREADCRUMB" => false];
if (!$AUTH->serverPermissionCheck("VIEW-ANALYTICS")) die($TWIG->render('404.twig', $PAGEDATA));

$bCMS->pruneAnalyticsEvents(); // Clear out a batch of events older than the retention period (this also happens now and then on ordinary requests)

$PAGEDATA['analyticsEventsCount'] = $DBLIB->getValue ("analyticsEvents", "count(analyticsEvents_id)");

echo $TWIG->render('server/analytics/analytics_index.twig', $PAGEDATA);
?>





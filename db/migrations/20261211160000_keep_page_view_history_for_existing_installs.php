<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class KeepPageViewHistoryForExistingInstalls extends AbstractMigration
{
    /**
     * Page view history (analyticsEvents) is now deleted once it is older than ANALYTICS_RETENTION_DAYS, 90 days by
     * default. Deleting can't be undone, so an install that already holds older history keeps it all (0) until its
     * administrator chooses a retention period. New installs get the default.
     */
    public function up(): void
    {
        if ($this->fetchRow("SELECT config_key FROM config WHERE config_key = 'ANALYTICS_RETENTION_DAYS'")) return;
        if (getenv('CONFIG_ANALYTICS_RETENTION_DAYS') !== false && strlen(getenv('CONFIG_ANALYTICS_RETENTION_DAYS')) > 0) return;

        // Events are stored in time order, so the first is the oldest
        $oldest = $this->fetchRow("SELECT analyticsEvents_timestamp < DATE_SUB(NOW(), INTERVAL 90 DAY) AS expired FROM analyticsEvents ORDER BY analyticsEvents_id ASC LIMIT 1");
        if ($oldest && $oldest['expired']) {
            $this->execute("INSERT INTO config (config_key, config_value) VALUES ('ANALYTICS_RETENTION_DAYS', '0')");
        }
    }

    public function down(): void
    {
        // Nothing to undo: the stored value is a setting the administrator can change
    }
}

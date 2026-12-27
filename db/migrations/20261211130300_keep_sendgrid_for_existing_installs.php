<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class KeepSendgridForExistingInstalls extends AbstractMigration
{
    /**
     * The default email provider has changed from Sendgrid to SMTP. An install that chose Sendgrid never
     * stored that choice, as it was the default, so store it for installs that have an email API key but
     * no provider, to keep their emails going through Sendgrid.
     */
    public function up(): void
    {
        if ($this->fetchRow("SELECT config_key FROM config WHERE config_key = 'EMAILS_PROVIDER'")) return;
        if (getenv('CONFIG_EMAILS_PROVIDER') !== false && strlen(getenv('CONFIG_EMAILS_PROVIDER')) > 0) return;

        $storedKey = $this->fetchRow("SELECT config_key FROM config WHERE config_key = 'EMAILS_PROVIDERS_APIKEY' AND config_value IS NOT NULL AND config_value != ''");
        $environmentKey = getenv('bCMS__SendGridAPIKEY') !== false && strlen(getenv('bCMS__SendGridAPIKEY')) > 0;
        if ($storedKey || $environmentKey) {
            $this->execute("INSERT INTO config (config_key, config_value) VALUES ('EMAILS_PROVIDER', 'Sendgrid')");
        }
    }

    public function down(): void
    {
        // Nothing to undo: a stored provider reads the same before and after the default changed
    }
}

<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class GenerateInstallKeys extends AbstractMigration
{
    /**
     * A new install used to ask for its JWT key and telemetry ID on the first-run setup form, which anyone who
     * reached the site first could submit. Generate them here instead, so that an install with CONFIG_ROOTURL set
     * needs no setup form at all, and the form never takes a key from a visitor. Installs that already have
     * them keep theirs.
     */
    public function up(): void
    {
        $generate = function (string $alphabet, int $length): string {
            $value = '';
            for ($i = 0; $i < $length; $i++) $value .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            return $value;
        };
        $values = [
            // The same shapes the config form suggests (src/common/libs/Config/configStructureArray.php)
            'AUTH_JWTKey' => $generate('ABCDEFGHKMNOPQRSTUVWXYZ0123456789', 64),
            'TELEMETRY_NANOID' => $generate('_-0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', 21),
        ];
        foreach ($values as $key => $value) {
            if ($this->fetchRow("SELECT config_key FROM config WHERE config_key = '" . $key . "' AND config_value IS NOT NULL AND config_value != ''")) continue;
            $this->execute("REPLACE INTO config (config_key, config_value) VALUES ('" . $key . "', '" . $value . "')");
        }
    }

    public function down(): void
    {
        // Nothing to undo: removing the keys would log everyone out and start a new telemetry installation
    }
}

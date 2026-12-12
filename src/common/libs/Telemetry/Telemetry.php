<?php
class Telemetry
{
    const TELEMETRY_URL = "https://telemetry.bithell.studio/projects/adam-rms/upload.json";
    const TELEMETRY_INTERVAL = 86400; // Telemetry is sent at most this often (in seconds)
    const TELEMETRY_LAST_SENT_KEY = "TELEMETRY_LAST_SENT"; // Row of the config table holding the unix time of the last attempt. It is not a setting, so isn't in the config structure
    /**
     * Called on each login, but does its work at most once a day, and never lets a problem with telemetry stop or hold up the login
     */
    public function logTelemetry()
    {
        try {
            if ($this->sentRecently()) return;
            $this->sendTelemetry();
        } catch (Throwable $e) {
            if (isset($GLOBALS['bCMS'])) $GLOBALS['bCMS']->resetDatabaseQuery(); // Or the login's next query would carry the failed query's conditions
            trigger_error($e->getMessage(), E_USER_WARNING);
        }
    }
    private function sentRecently()
    {
        global $DBLIB;
        $DBLIB->where("config_key", self::TELEMETRY_LAST_SENT_KEY);
        $lastSent = $DBLIB->getValue("config", "config_value");
        return is_numeric($lastSent) and $lastSent <= time() and $lastSent > (time() - self::TELEMETRY_INTERVAL);
    }
    private function sendTelemetry()
    {
        global $CONFIGCLASS, $bCMS, $DBLIB;
        $limitedMode = $CONFIGCLASS->get("TELEMETRY_MODE") == 'Limited';
        $data = [
            "rootUrl" => $CONFIGCLASS->get("ROOTURL"),
            "nanoid" => $CONFIGCLASS->get("TELEMETRY_NANOID"),
            "version" => $bCMS->getVersionNumber(),
            "devMode" => $CONFIGCLASS->get("DEV"),
            "hidden" => $CONFIGCLASS->get("TELEMETRY_SHOW_URL") == 'Disabled',
            "userDefinedString" => $CONFIGCLASS->get("TELEMETRY_NOTES"),
            "metaData" => [
                "instances" => false,
                "users" => false,
                "assetsCount" => false,
                "assetsValueUSD" => false,
                "assetsMassKg" => false,
            ],
        ];
        $DBLIB->where("instances_deleted", 0);
        $data['metaData']['instances'] = $DBLIB->getValue("instances", "COUNT(instances_id)");
        if (!$limitedMode) {
            $DBLIB->where("users_deleted", 0);
            $data['metaData']['users'] = $DBLIB->getValue("users", "COUNT(users_userid)");

            $DBLIB->where("assets_deleted", 0);
            $DBLIB->join("assetTypes", "assets.assetTypes_id=assetTypes.assetTypes_id", "LEFT");
            $assetValues = $DBLIB->getOne("assets", ["COUNT(assets_id) AS count", "SUM(assetTypes_value) AS value", "SUM(assetTypes_mass) AS mass"]);
            $data['metaData']['assetsCount'] = $assetValues['count'];
            //$data['metaData']['assetsValueUSD'] = round($assetValues['value'],0); // This value is not adjusted for currency so is considered unreliable
            $data['metaData']['assetsMassKg'] = round($assetValues['mass'], 0);
        }
        // Recorded before the request is made, so a telemetry server that can't be reached slows at most one login a day
        $DBLIB->replace("config", ["config_key" => self::TELEMETRY_LAST_SENT_KEY, "config_value" => time()]);
        try {
            if ($CONFIGCLASS->get("DEV") !== true) { // Skip telemetry in dev mode, but only at the last minute to ensure bugs are caught in dev with the above
                $curl = curl_init();
                curl_setopt($curl, CURLOPT_URL, self::TELEMETRY_URL);
                curl_setopt($curl, CURLOPT_CUSTOMREQUEST, "PUT");
                curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($data));
                curl_setopt($curl, CURLOPT_USERAGENT, 'api');
                curl_setopt($curl, CURLOPT_HEADER, false);
                curl_setopt($curl, CURLOPT_FORBID_REUSE, true);
                curl_setopt($curl, CURLOPT_CONNECTTIMEOUT, 1);
                curl_setopt($curl, CURLOPT_TIMEOUT, 3); // The whole request, so a server that accepts the connection and then stalls can't hold up the login
                curl_setopt($curl, CURLOPT_NOSIGNAL, true);
                curl_setopt($curl, CURLOPT_DNS_CACHE_TIMEOUT, 120);
                curl_setopt($curl, CURLOPT_FRESH_CONNECT, true);
                curl_setopt($curl, CURLOPT_RETURNTRANSFER, true);
                $response = curl_exec($curl);
                curl_close($curl);
            }
        } catch (Throwable $e) {
            trigger_error($e->getMessage(), E_USER_WARNING);
        }
    }
}

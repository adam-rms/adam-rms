<?php
require_once __DIR__ . '/configStructureArray.php';

class ConfigValueNotSet extends Exception
{
}

/**
 * Server-wide configuration: the settings defined in configStructureArray.php.
 *
 * A setting's value comes from the first of these that has one:
 *   1. An environment variable: CONFIG_ followed by the key, or the key's older name (envFallback). Either can have
 *      _FILE added to name a file that holds the value. The value is checked with the key's verifyMatch, and one
 *      that fails is not used (see _fromEnvironment)
 *   2. The config table, which the config page (server/config.php) and the first-run setup form save to
 *   3. The key's default
 * A required key with none of these is listed in CONFIG_MISSING_VALUES, and head.php shows the setup form until it
 * has one.
 *
 * The environment comes first so that an install can be described, and repaired, from outside: a wrong value saved
 * in the database (such as a Root URL that stops anyone logging in) can always be overridden. Self-hosters' guide:
 * website/docs/hosting/configuration-reference.md - update it when this changes.
 */
class Config
{
  protected MysqliDb $DBLIB;
  public array $CONFIG_STRUCTURE;
  public array $CONFIG_MISSING_VALUES;
  protected array $DBCACHE; // Values worked out for this request, wherever they came from (the environment, the database or a default)
  protected array $GETCACHE = []; // Values get() has already worked out during this request that aren't in DBCACHE (those with no value, or a default)
  protected array $ENVCACHE = []; // What _fromEnvironment() found for each key during this request
  protected array $SOURCES = []; // Where each value worked out during this request came from: "environment", "database" or "default"
  public function __construct()
  {
    global $DBLIB, $configStructureArray;
    $this->DBLIB = $DBLIB;
    $this->CONFIG_STRUCTURE = $configStructureArray;
    $this->CONFIG_MISSING_VALUES = [];
    $this->_setupCache();
  }
  protected function _setupCache()
  {
    /**
     * Download all the config values that are not special requests, and cache them to improve performance by consolidating to one query
     */
    $this->DBCACHE = [];
    $this->GETCACHE = [];
    $this->ENVCACHE = [];
    $this->SOURCES = [];
    $this->CONFIG_MISSING_VALUES = [];
    $downloadNow = [];
    foreach ($this->CONFIG_STRUCTURE as $key => $value) {
      if ($value['specialRequest'] === false) {
        $downloadNow[] = $key;
      }
    }
    $this->DBLIB->where("config_key", $downloadNow, "IN");
    try {
      $downloadNowResults = $this->DBLIB->get("config", null, ["config_key", "config_value"]);
    } catch (Exception $e) {
      // TODO use twig for this
      if (getenv('DEV_MODE') == "true") {
          echo "Could not connect to database: " . $e->getMessage() . "\n\n\nPlease doulbe check you have setup environment variables correctly for the database connection.";
          exit;
      } else {
          echo "Could not connect to database";
          exit;
      }
    }
    $stored = [];
    foreach ($downloadNowResults as $value) {
      $stored[$value['config_key']] = $value['config_value'];
    }
    foreach ($downloadNow as $value) {
      try {
        $this->DBCACHE[$value] = $this->_resolve($value, $stored[$value] ?? null);
      } catch (ConfigValueNotSet) {
        $this->CONFIG_MISSING_VALUES[] = $value;
      }
    }
    $this->DBCACHE['DEV'] = (getenv('DEV_MODE') == "true" ? true : false); //This is a bit of a special case, as it will always pull from ENV
  }
  public function getConfigArray()
  {
    return $this->DBCACHE;
  }
  public function get($key)
  {
    if (isset($this->DBCACHE[$key])) return $this->DBCACHE[$key];
    if (array_key_exists($key, $this->GETCACHE)) return $this->GETCACHE[$key];
    if (!isset($this->CONFIG_STRUCTURE[$key])) throw new Exception("Unknown config key presented");

    $stored = null;
    if ($this->_fromEnvironment($key)['value'] === null) { // The environment wins, so there's no need to ask the database when it has a value
      $this->DBLIB->where("config_key", $key);
      $stored = $this->DBLIB->getValue("config", "config_value");
    }
    try {
      $value = $this->_resolve($key, $stored);
    } catch (ConfigValueNotSet) {
      $value = false;
    }
    if (($this->SOURCES[$key] ?? null) === "default" or $value === false or $value === null) $this->GETCACHE[$key] = $value;
    else $this->DBCACHE[$key] = $value;
    return $value;
  }

  /**
   * Works out a setting's value. An environment variable wins, so that an install can be set up (and repaired) from
   * its docker-compose.yml or equivalent; then the value saved from the config page; then the default.
   * @param mixed $stored The value in the config table, or null/false if there isn't one
   */
  protected function _resolve($key, $stored)
  {
    unset($this->SOURCES[$key]);
    $environment = $this->_fromEnvironment($key);
    if ($environment['value'] !== null) {
      $this->SOURCES[$key] = "environment";
      return $environment['value'];
    }
    if ($stored !== null and $stored !== false) {
      $this->SOURCES[$key] = "database";
      return $stored;
    }
    if ($this->CONFIG_STRUCTURE[$key]['default'] !== false) {
      $this->SOURCES[$key] = "default";
      return $this->CONFIG_STRUCTURE[$key]['default'];
    }
    throw new ConfigValueNotSet("No value set for required config key $key");
  }

  /**
   * The environment variables that set a key, most preferred first: CONFIG_ followed by the key, then the older name
   * some keys had (envFallback), which keeps working. Each can also be given with _FILE on the end, naming a file
   * that holds the value (for Docker secrets).
   */
  public function environmentVariables($key)
  {
    $names = ["CONFIG_" . $key];
    $legacy = $this->CONFIG_STRUCTURE[$key]['envFallback'] ?? false;
    if (is_string($legacy) and strlen($legacy) > 0 and !in_array($legacy, $names)) $names[] = $legacy;
    return $names;
  }

  /**
   * The value the environment gives a key, checked in the same way as a value typed into the config page.
   * @return array value (null if the environment doesn't set the key, or what it gives can't be used), variable (the
   *               variable the value came from) and warnings (what's wrong with variables that are set)
   */
  protected function _fromEnvironment($key)
  {
    if (isset($this->ENVCACHE[$key])) return $this->ENVCACHE[$key];
    $structure = $this->CONFIG_STRUCTURE[$key];
    $result = ["value" => null, "variable" => null, "warnings" => []];
    foreach ($this->environmentVariables($key) as $name) {
      foreach ([$name, $name . "_FILE"] as $variable) {
        $value = getenv($variable);
        if ($value === false or strlen($value) < 1) continue; // An empty variable is the same as one that isn't set
        if ($variable !== $name) {
          $file = $value;
          $value = (is_file($file) and is_readable($file)) ? file_get_contents($file) : false;
          if ($value === false) {
            $result['warnings'][] = $variable . " names a file that can't be read (" . $file . ")";
            continue;
          }
          $value = trim($value);
          if (strlen($value) < 1) {
            $result['warnings'][] = $variable . " names an empty file (" . $file . ")";
            continue;
          }
        }
        $error = null;
        if (strlen($value) < $structure['form']['minlength']) $error = "Value too short";
        else if (strlen($value) > $structure['form']['maxlength']) $error = "Value too long";
        else {
          $verify = $structure['form']['verifyMatch']($value, $structure['form']['options']);
          if ($verify['valid']) $value = $verify['value'];
          else $error = $verify['error'];
        }
        if ($error === null and ($value === null or $value === '')) continue;
        if ($error !== null and !($structure['envUseIfInvalid'] ?? false)) {
          $result['warnings'][] = $variable . " is set, but its value can't be used and has been ignored: " . $error;
          continue;
        }
        if ($error !== null) $result['warnings'][] = $variable . " is set to a value with a problem: " . $error;
        if ($result['variable'] === null) {
          $result['value'] = $value;
          $result['variable'] = $variable;
        } else $result['warnings'][] = $variable . " is set, but " . $result['variable'] . " is used instead";
      }
    }
    return $this->ENVCACHE[$key] = $result;
  }

  /**
   * Everything wrong with the environment variables that set config: values that can't be used, and variables that
   * start with CONFIG_ but don't match a setting (most likely a typing mistake)
   * @return string[]
   */
  public function environmentWarnings()
  {
    $warnings = [];
    $known = [];
    foreach (array_keys($this->CONFIG_STRUCTURE) as $key) {
      $warnings = array_merge($warnings, $this->_fromEnvironment($key)['warnings']);
      foreach ($this->environmentVariables($key) as $name) {
        $known[] = $name;
        $known[] = $name . "_FILE";
      }
    }
    foreach (array_keys(getenv()) as $variable) {
      if (str_starts_with((string) $variable, "CONFIG_") and !in_array($variable, $known)) $warnings[] = $variable . " is set, but there is no setting with that name";
    }
    return $warnings;
  }

  /**
   * Where a key's value comes from: "environment", "database", "default", or null if it has no value
   */
  public function source($key)
  {
    if (!array_key_exists($key, $this->SOURCES) and !array_key_exists($key, $this->GETCACHE) and !in_array($key, $this->CONFIG_MISSING_VALUES)) $this->get($key);
    return $this->SOURCES[$key] ?? null;
  }

  public function formArrayBuild()
  {
    $stored = [];
    foreach ($this->DBLIB->get("config", null, ["config_key", "config_value"]) as $row) $stored[$row['config_key']] = $row['config_value'];
    $formArray = [];
    foreach ($this->CONFIG_STRUCTURE as $key => $value) {
      $formArray[$key] = [
        "form" => $value['form'],
      ];
      $formArray[$key]['form']['default'] = $value['form']['default']();
      $formArray[$key]['source'] = $this->source($key);
      $formArray[$key]['value'] = $this->get($key);
      $environment = $this->_fromEnvironment($key);
      $formArray[$key]['environment'] = [
        "name" => $this->environmentVariables($key)[0], // The variable to suggest to someone who wants to set this from the environment
        "variable" => $environment['variable'], // The variable that is setting it now, if one is
        "warnings" => $environment['warnings'],
        // True if a different value was saved from the config page before the variable was set, which is now ignored
        "overridesStored" => $environment['variable'] !== null and isset($stored[$key]) and strlen((string) $stored[$key]) > 0 and (string) $stored[$key] !== (string) $environment['value'],
      ];
    }
    return $formArray;
  }
  /**
   * Saves the values of a submitted config form
   * @param array $formInput The submitted form
   * @param bool $settingUp True for the first-run setup form, which anyone who can reach the site can submit: only
   *                        required settings that nothing has given a value yet can be set from it
   * @return true|array True if saved, or an array of errors by key
   */
  public function formArrayProcess($formInput, $settingUp = false)
  {
    $changesToMake = [];
    $errors = [];
    foreach ($this->CONFIG_STRUCTURE as $key => $value) {
      $source = $this->source($key);
      if ($source === "environment") continue; // Set by an environment variable, which wins, so there is nothing to save
      if ($settingUp and (!$value['form']['required'] or $source === "database")) continue;
      if (isset($formInput[$key]) and is_string($formInput[$key])) {
        $currentValue = $this->get($key);
        if ($value['form']['type'] === 'secret' and $currentValue !== null and $currentValue !== false and strlen($formInput[$key]) < 1) {
          continue;
        }
        if ($source !== null and $formInput[$key] === (string) $currentValue) continue; // Unchanged, so leave it coming from where it comes from now
        if (strlen($formInput[$key]) < 1 and !$value['form']['required']) {
          // Left blank. Where a blank is the same as no value (there's no default, or it's a number), remove what's
          // saved rather than saving a blank, which would be mistaken for a value. Elsewhere a blank replaces the default.
          $hasDefault = ($value['default'] !== false and $value['default'] !== null and $value['form']['type'] !== 'number');
          if ($hasDefault) $changesToMake[] = ["config_key" => $key, "config_value" => ""];
          else if ($source === "database") $changesToMake[] = ["config_key" => $key, "config_value" => null];
          continue;
        }
        if (strlen($formInput[$key]) < $value['form']['minlength']) {
          $errors[$key] = "Value too short";
          continue;
        } else if (strlen($formInput[$key]) > $value['form']['maxlength']) {
          $errors[$key] = "Value too long";
          continue;
        }
        $matchVerify = $value['form']['verifyMatch']($formInput[$key], $value['form']['options']);
        if (!$matchVerify['valid']) {
          $errors[$key] = $matchVerify['error'];
          continue;
        }
        if ($source !== null and (string) $matchVerify['value'] === (string) $currentValue) continue;
        $changesToMake[] = ["config_key" => $key, "config_value" => $matchVerify['value']];
      } else if ($value['form']['required'] and $source === null) {
        $errors[$key] = "Value required";
      }
    }
    if (count($errors) > 0) return $errors;
    foreach ($changesToMake as $value) {
      if ($value['config_value'] === null) {
        $this->DBLIB->where("config_key", $value['config_key']);
        $update = $this->DBLIB->delete("config");
      } else $update = $this->DBLIB->replace("config", $value);
      if (!$update) throw new Exception("Failed to update config value in database");
    }
    $this->_setupCache();
    return true;
  }
}

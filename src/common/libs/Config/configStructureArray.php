<?php
$configStructureArray = [
  "ROOTURL" => [
    "form" => [
      "type" => "url", // The type of field this is (secret, text, number, url, select)
      "default" => function () { // Default value for the text box
        return 'http://' . $_SERVER['HTTP_HOST'];
      },
      "name" => "Root URL", // The name of the field to be shown to the user
      "description" => "The URL of the site that is used as a point of reference for all links and emails. This is an important URL, because if it is misconfigured it will prevent you from logging in. It is probably https://yourdomain.com or https://yourdomain.com/adamrms or http://localhost:8080. It must not end in a trailing slash.", // A description of the field to be shown to the user
      "group" => "General", // The group this field belongs to
      "required" => true, // Is this value required? Or can it be left blank
      "maxlength" => 255, // This is the maximum length of the string (if of string type)
      "minlength" => 10, // This is the minimum length of the string (if of string type)
      "options" => [], // An array of options that can be selected for a select dropdown
      "verifyMatch" => function ($value, $options) { // A filter which takes the value provided by the user, the options array in the config, and returns an array with the following keys: valid, value, error
        $checkedValue = filter_var($value, FILTER_VALIDATE_URL);
        if ($checkedValue !== false) return ["valid" => true, "value" => rtrim($checkedValue, '/'), "error" => null];
        else return ["valid" => false, "value" => null, "error" => "Invalid URL"];
      },
    ],
    "specialRequest" => false, // Should this value by downloaded for every single pageload? True is reccomended for values that are used by every single page or are used by twig, and so should be taken from the database in a bulk call to improve performance
    "default" => false, // Default value if one is not in the database (false to fail if not in database)
    "envFallback" => "CONFIG_ROOTURL", // If the value isn't in the database, use this environment variable (false to not use one)
  ],
  "TIMEZONE" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Europe/London";
      },
      "name" => "Timezone",
      "group" => "General",
      "description" => "The timezone to use for AdamRMS",
      "required" => true,
      "maxlength" => 1000,
      "minlength" => 1,
      "options" => DateTimeZone::listIdentifiers(DateTimeZone::ALL),
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid timezone"];
      }
    ],
    "specialRequest" => false,
    "default" => "Europe/London",
    "envFallback" => false,
  ],
  "EMAILS_ENABLED" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Disabled";
      },
      "name" => "Email sending",
      "group" => "Email",
      "description" => "Should AdamRMS send emails to users? If this is enabled then a provider must be setup below. Enabling this option will also require users to verify their email addresses on signup.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 5,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => false,
    "default" => "Disabled",
    "envFallback" => "CONFIG_EMAILS_ENABLED",
  ],
  "EMAILS_PROVIDER" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Sendgrid";
      },
      "name" => "Email provider",
      "group" => "Email",
      "description" => "Which provider should AdamRMS use to send emails to users? This option is ignored if email sending is disabled.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 4,
      "options" => ["Sendgrid", "Mailgun", "Postmark", "SMTP", "Cloudflare"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "Sendgrid",
    "envFallback" => "CONFIG_EMAILS_PROVIDER",
  ],
  "EMAILS_FROMEMAIL" => [
    "form" => [
      "type" => "email",
      "default" => function () {
        return "adamrms@example.com";
      },
      "name" => "From email address",
      "group" => "Email",
      "description" => "The email address to send emails from",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        $checkedValue = filter_var($value, FILTER_VALIDATE_EMAIL);
        if ($checkedValue) return ["valid" => true, "value" => $checkedValue, "error" => null];
        else return ["valid" => false, "value" => "", "error" => "Invalid email address"];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_EMAILS_FROM_EMAIL",
  ],
  "EMAILS_PROVIDERS_APIKEY" => [
    "form" => [
      "type" => "secret",
      "default" => function () {
        return "";
      },
      "name" => "Email Service API key",
      "group" => "Email",
      "description" => "If Sendgrid, Mailgun, Postmark or Cloudflare is selected above, the API key/token to use to send emails",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "bCMS__SendGridAPIKEY",
  ],
  "EMAILS_PROVIDERS_MAILGUN_LOCATION" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "";
      },
      "name" => "Mailgun Server Location",
      "group" => "Email",
      "description" => "If Mailgun is selected above, whether to use the US or EU Mailgun servers",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => ["US", "EU"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],
  "EMAILS_PROVIDERS_CLOUDFLARE_ACCOUNT_ID" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "";
      },
      "name" => "Cloudflare Account ID",
      "group" => "Email",
      "description" => "If Cloudflare is selected above, the Cloudflare Account ID to use for sending emails",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_EMAILS_CLOUDFLARE_ACCOUNT_ID",
  ],
  "EMAILS_SMTP_SERVER" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "smtp.example.com";
      },
      "name" => "SMTP server address",
      "group" => "Email",
      "description" => "If SMTP is selected above, the SMTP server to send emails from",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_EMAILS_SMTP_SERVER",
  ],
  "EMAILS_SMTP_USERNAME" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "user@example.com";
      },
      "name" => "SMTP server username",
      "group" => "Email",
      "description" => "If SMTP is selected above, the username to connect to the SMTP server with",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],
  "EMAILS_SMTP_PASSWORD" => [
    "form" => [
      "type" => "secret",
      "default" => function () {
        return "password";
      },
      "name" => "SMTP server password",
      "group" => "Email",
      "description" => "If SMTP is selected above, the password to connect to the SMTP server with",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],
  "EMAILS_SMTP_PORT" => [
    "form" => [
      "type" => "number",
      "default" => function () {
        return 465;
      },
      "name" => "SMTP server port",
      "group" => "Email",
      "description" => "If SMTP is selected above, the port to connect to the SMTP server on",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => true,
    "default" => 465,
    "envFallback" => "CONFIG_EMAILS_SMTP_PORT",
  ],
  "EMAILS_SMTP_ENCRYPTION" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "SSL";
      },
      "name" => "SMTP encryption type",
      "group" => "Email",
      "description" => "If SMTP is selected above, the encryption type to use when connecting to the SMTP server",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => ["None", "SSL", "TLS"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "SSL",
    "envFallback" => false,
  ],
  "EMAILS_FOOTER" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Email Footer",
      "group" => "Email",
      "description" => "Footer for emails.",
      "required" => false,
      "maxlength" => 65535,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => true,
    "default" => "<br/>AdamRMS is a fully-featured asset, project and rental management platform for Theatre, AV & Broadcast. To find out more about what it could do for your business, visit <a href=\"https://adam-rms.com\">adam-rms.com</a>.",
    "envFallback" => false,
  ],
  "ERRORS_PROVIDERS_SENTRY" => [
    "form" => [
      "type" => "secret",
      "default" => function () {
        return "";
      },
      "name" => "Sentry.io API key",
      "group" => "Error Handling",
      "description" => "The Sentry.io API key to use to send log errors to Sentry.io - this is normally only used if you are developing AdamRMS",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => null];
      }
    ],
    "specialRequest" => false,
    "default" => null,
    "envFallback" => "bCMS__SENTRYLOGIN",
  ],
  "AUTH_SIGNUP_ENABLED" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Enabled";
      },
      "name" => "User Signup",
      "group" => "Security & Login",
      "description" => "Can new users create an account? Disabling this means new users can't sign up themselves.",
      "required" => true,
      "maxlength" => 255,
      "minlength" => 5,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => false,
    "default" => "Enabled",
    "envFallback" => "CONFIG_SIGNUP_ENABLED",
  ],
  "AUTH_JWTKey" => [
    "form" => [
      "type" => "secret",
      "default" => function () {
        $characters = 'ABCDEFGHKMNOPQRSTUVWXYZ0123456789';
        $charactersLength = strlen($characters);
        $randomString = '';
        for ($i = 0; $i < 64; $i++) {
          $randomString .= $characters[rand(0, $charactersLength - 1)];
        }
        return $randomString;
      },
      "name" => "JWT Key",
      "group" => "Security & Login",
      "description" => "The JWT key to use for signing JWTs. This should be a random value that you keep secret of 64 characters. If you are setting up AdamRMS for the first time, then the default generated value will be fine. Changing this later will invalidate all existing JWTs.",
      "required" => true,
      "maxlength" => 64,
      "minlength" => 64,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        $checkedValue = filter_var($value, FILTER_VALIDATE_REGEXP, ["options" => ["regexp" => "/^[A-Z0-9]+$/"]]);
        if ($checkedValue) return ["valid" => true, "value" => $checkedValue, "error" => null];
        else return ["valid" => false, "value" => null, "error" => "Invalid JWT key"];
      }
    ],
    "specialRequest" => false,
    "default" => false,
    "envFallback" => "CONFIG_AUTH_JWTKey",
  ],
  "MIGRATE_SIGNING_KEY" => [
    "form" => [
      "type" => "secret",
      "default" => function () {
        return null;
      },
      "name" => "Migration key",
      "group" => "Security & Login",
      "description" => "Only needed if businesses on this installation are moving to the new version of AdamRMS. A long random password, at least 32 characters, which must also be given to the new version. It lets a user confirm to the new version that they are allowed to migrate a business. Leave blank to keep this turned off.",
      "required" => false,
      "maxlength" => 128,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        if ($value === null or $value === "" or strlen($value) >= 32) return ["valid" => true, "value" => $value, "error" => ''];
        else return ["valid" => false, "value" => null, "error" => "The migration key must be at least 32 characters"];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_MIGRATE_SIGNING_KEY",
  ],
  "AUTH_NEXTHASH" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "sha256";
      },
      "name" => "Next password hashing algorithm",
      "group" => "Security & Login",
      "description" => "The hashing algorithm to use for new passwords. Changing this will not require users to change their passwords, but it will change the hashing algorithm the next time a given user changes their password.",
      "required" => false,
      "maxlength" => 6,
      "minlength" => 6,
      "options" => ["sha256", "sha512"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid hashing algorithm"];
      }
    ],
    "specialRequest" => false,
    "default" => "sha256",
    "envFallback" => false,
  ],
  "CSP_ENABLED" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Disabled";
      },
      "name" => "Content Security Policy",
      "group" => "Security & Login",
      "description" => "Whether to send a Content-Security-Policy header with every page response. Enabling this improves security but may block uploads to storage providers whose endpoints are not in the built-in allowlist (e.g. custom Backblaze B2 or MinIO endpoints). Disable if you experience network errors when uploading files.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 5,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => false,
    "default" => "Disabled",
    "envFallback" => "CONFIG_CSP_ENABLED",
  ],
  "AUTH_PROVIDERS_GOOGLE_KEYS_ID" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Google Auth Key",
      "group" => "Authentication",
      "description" => "The ID key for Google authentication. When configuring Google authentication, set the redirect URIs to https://YOURROOTURL/login/oauth/google.php and https://YOURROOTURL/api/account/oauth-link/google.php",
      "required" => false,
      "maxlength" => 100,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],

  "AUTH_PROVIDERS_GOOGLE_KEYS_SECRET" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Google Auth Secret",
      "group" => "Authentication",
      "description" => "The secret key for Google authentication.",
      "required" => false,
      "maxlength" => 100,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],

  "AUTH_PROVIDERS_GOOGLE_SCOPE" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return 'https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';
      },
      "name" => "Google Auth Scope",
      "group" => "Authentication",
      "description" => "The scope for Google authentication. You would only usually change this if you are developing AdamRMS.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => 'https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
    "envFallback" => false,
  ],
  "AUTH_PROVIDERS_MICROSOFT_APP_ID" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Microsoft Auth App ID",
      "group" => "Authentication",
      "description" => "The App ID key for Microsoft authentication. When configuring Microsoft authentication, set the redirect URIs to https://YOURROOTURL/login/oauth/microsoft.php and https://YOURROOTURL/api/account/oauth-link/microsoft.php",
      "required" => false,
      "maxlength" => 100,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],

  "AUTH_PROVIDERS_MICROSOFT_KEYS_SECRET" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Microsoft Auth Secret",
      "group" => "Authentication",
      "description" => "The secret key for Microsoft authentication.",
      "required" => false,
      "maxlength" => 100,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],
  "PROJECT_NAME" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "AdamRMS";
      },
      "name" => "Whitelabel project name override",
      "description" => "What do you call AdamRMS within your organisation?",
      "group" => "Customisation",
      "required" => false,
      "maxlength" => 20,
      "minlength" => 2,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        $checkedValue = filter_var($value, FILTER_VALIDATE_REGEXP, ["options" => ["regexp" => "/^[a-zA-Z0-9_ ]+$/"]]);
        if ($checkedValue) return ["valid" => true, "value" => $checkedValue, "error" => null];
        else return ["valid" => false, "value" => null, "error" => "Invalid name"];
      }
    ],
    "specialRequest" => false,
    "default" => "AdamRMS",
    "envFallback" => "CONFIG_PROJECT_NAME",
  ],
  "LINKS_USERGUIDEURL" => [
    "form" => [
      "type" => "url",
      "default" => function () {
        return "https://adam-rms.com/docs/v1/user-guide/";
      },
      "name" => "User guide URL",
      "group" => "Customisation",
      "description" => "The URL of the user guide, which is linked to from the help buttons",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        $checkedValue = filter_var($value, FILTER_VALIDATE_URL);
        if ($checkedValue) return ["valid" => true, "value" => $checkedValue, "error" => null];
        else return ["valid" => false, "value" => "", "error" => "Invalid URL"];
      }
    ],
    "specialRequest" => false,
    "default" => "https://adam-rms.com/docs/v1/user-guide/",
    "envFallback" => false,
  ],
  "LINKS_SUPPORTURL" => [
    "form" => [
      "type" => "url",
      "default" => function () {
        return "https://adam-rms.com/support/";
      },
      "name" => "Support URL",
      "group" => "Customisation",
      "description" => "The URL for links to the support page",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        $checkedValue = filter_var($value, FILTER_VALIDATE_URL);
        if ($checkedValue) return ["valid" => true, "value" => $checkedValue, "error" => null];
        else return ["valid" => false, "value" => "", "error" => "Invalid URL"];
      }
    ],
    "specialRequest" => false,
    "default" => "https://adam-rms.com/support/",
    "envFallback" => false,
  ],
  "LINKS_TERMSOFSERVICEURL" => [
    "form" => [
      "type" => "url",
      "default" => function () {
        return null;
      },
      "name" => "Terms of service URL",
      "group" => "Customisation",
      "description" => "The URL to the terms of service page. This is linked to from the login page. If this is not set, the link will not be shown.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        $checkedValue = filter_var($value, FILTER_VALIDATE_URL);
        if ($checkedValue) return ["valid" => true, "value" => $checkedValue, "error" => null];
        else return ["valid" => false, "value" => "", "error" => "Invalid URL"];
      }
    ],
    "specialRequest" => false,
    "default" => null,
    "envFallback" => false,
  ],
  "FOOTER_ANALYTICS" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Analytics Tracking Links",
      "group" => "Customisation",
      "description" => "Code to insert into the footer of all pages, such as a Google Analytics tracking link",
      "required" => false,
      "maxlength" => 2000,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => false,
    "default" => null,
    "envFallback" => false,
  ],
  "ANALYTICS_CLARITY_PROJECT_ID" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Microsoft Clarity Project ID",
      "group" => "Customisation",
      "description" => "The Microsoft Clarity project ID to use for session recording and heatmaps. Leave blank to disable Clarity.",
      "required" => false,
      "maxlength" => 64,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => false,
    "default" => null,
    "envFallback" => "bCMS__CLARITY_PROJECT_ID",
  ],
  "FILES_ENABLED" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Disabled";
      },
      "name" => "File storage enabled",
      "group" => "File Storage",
      "description" => "Whether file storage is enabled or disabled. If disabled, AdamRMS will not allow users to upload files.",
      "required" => false,
      "maxlength" => 8,
      "minlength" => 7,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => false,
    "default" => "Disabled",
    "envFallback" => "CONFIG_FILES_ENABLED",
  ],
  "FILES_STORAGE_DRIVER" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "S3";
      },
      "name" => "File storage driver",
      "group" => "File Storage",
      "description" => "Where uploaded files are kept: in an S3-compatible bucket (AWS S3, Backblaze B2, Cloudflare R2, MinIO etc.), or in a folder on this server (Local), which needs no other service. Changing this only affects new uploads - existing files stay where they are, and can be moved with bin/file-storage.php.",
      "required" => false,
      "maxlength" => 5,
      "minlength" => 2,
      "options" => ["S3", "Local"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => false,
    "default" => "S3",
    "envFallback" => "CONFIG_FILES_STORAGE_DRIVER",
  ],
  "FILES_LOCAL_PATH" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return dirname(__DIR__, 4) . "/storage";
      },
      "name" => "Local file storage folder",
      "group" => "File Storage",
      "description" => "For the Local storage driver: the absolute path of the folder on this server to keep uploaded files in. It must be writable by the web server, should be outside the web root, and should be backed up. In Docker, mount a volume here.",
      "required" => false,
      "maxlength" => 1024,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        $value = rtrim(trim($value), "/\\");
        if (!preg_match('#^(/|[A-Za-z]:[\\\\/])#', $value)) return ["valid" => false, "value" => null, "error" => "The folder must be an absolute path"];
        if (!is_dir($value) and !@mkdir($value, 0775, true)) return ["valid" => false, "value" => null, "error" => "The folder doesn't exist and couldn't be created"];
        if (!is_writable($value)) return ["valid" => false, "value" => null, "error" => "The web server can't write to the folder"];
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => dirname(__DIR__, 4) . "/storage",
    "envFallback" => "CONFIG_FILES_LOCAL_PATH",
  ],
  "AWS_S3_KEY" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return getenv('bCMS__AWS_SERVER_KEY');
      },
      "name" => "AWS Server Key",
      "group" => "File Storage",
      "description" => "The AWS server key.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_AWS_S3_KEY",
  ],

  "AWS_S3_SECRET" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "AWS Server Secret Key",
      "group" => "File Storage",
      "description" => "The AWS server secret key.",
      "required" => false,
      "maxlength" => 2000,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_AWS_S3_SECRET",
  ],

  "AWS_S3_BUCKET" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "AWS S3 Bucket Name",
      "group" => "File Storage",
      "description" => "The AWS S3 bucket name.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_AWS_S3_BUCKET",
  ],

  "AWS_S3_BROWSER_ENDPOINT" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "https://s3.us-east-1.amazonaws.com";
      },
      "name" => "AWS S3 Bucket Browser Endpoint",
      "group" => "File Storage",
      "description" => "The AWS S3 bucket endpoint, which must be accessible over the internet for user browsers to upload files",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => "https://s3.us-east-1.amazonaws.com",
    "envFallback" => "CONFIG_AWS_S3_BROWSER_ENDPOINT",
  ],
  "AWS_S3_SERVER_ENDPOINT" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "https://s3.us-east-1.amazonaws.com";
      },
      "name" => "AWS S3 Bucket Server Endpoint",
      "group" => "File Storage",
      "description" => "The AWS S3 bucket endpoint for the server to use to upload files - this is almost certainly the same as the above, except in some very specific circumstances such as running in docker containers.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => "https://s3.us-east-1.amazonaws.com",
    "envFallback" => "CONFIG_AWS_S3_SERVER_ENDPOINT",
  ],
  "AWS_S3_ENDPOINT_PATHSTYLE" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Disabled";
      },
      "name" => "Should path-style requests be sent to the upload endpoint?",
      "group" => "File Storage",
      "description" => "This should be disabled for almost all providers",
      "required" => false,
      "maxlength" => 8,
      "minlength" => 7,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "Disabled",
    "envFallback" => "CONFIG_AWS_S3_ENDPOINT_PATHSTYLE",
  ],

  "AWS_S3_REGION" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "us-east-1";
      },
      "name" => "AWS S3 Bucket Region",
      "group" => "File Storage",
      "description" => "The AWS S3 bucket region.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => "us-east-1",
    "envFallback" => "CONFIG_AWS_S3_REGION",
  ],
  "AWS_CLOUDFRONT_ENABLED" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Disabled";
      },
      "name" => "AWS CloudFront Enabled",
      "group" => "File Storage",
      "description" => "Whether AWS CloudFront is enabled.",
      "required" => false,
      "maxlength" => 8,
      "minlength" => 7,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "Disabled",
    "envFallback" => false,
  ],

  "AWS_CLOUDFRONT_PRIVATEKEY" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "AWS CloudFront Private Key",
      "group" => "File Storage",
      "description" => "The AWS CloudFront private key.",
      "required" => false,
      "maxlength" => 2000,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => str_replace('\n', "\n", str_replace('"', '', $value)), "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],

  "AWS_CLOUDFRONT_KEYPAIRID" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "AWS CloudFront Key Pair ID",
      "group" => "File Storage",
      "description" => "The AWS CloudFront key pair ID.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],

  "AWS_CLOUDFRONT_ENDPOINT" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "AWS S3 CDN Endpoint",
      "group" => "File Storage",
      "description" => "The AWS S3 CDN endpoint. This is the URL that users will access the files from: it may be cloudfront, or it may be s3/an alternative.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_AWS_CLOUDFRONT_ENDPOINT",
  ],

  "CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Cloudflare Image Transformation Domain",
      "group" => "File Storage",
      "description" => "The domain for Cloudflare Image Transformations, used to optimise image delivery. When set, image file URLs will be routed through Cloudflare. For example: https://cdn.yourdomain.com",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        if ($value === null) {
          return ["valid" => true, "value" => null, "error" => ''];
        }

        $value = trim($value);

        if ($value === '') {
          return ["valid" => true, "value" => '', "error" => ''];
        }

        if (!filter_var($value, FILTER_VALIDATE_URL)) {
          return ["valid" => false, "value" => $value, "error" => 'Please enter a valid URL including http:// or https://'];
        }

        $parsedUrl = parse_url($value);

        if (
          $parsedUrl === false ||
          !isset($parsedUrl['scheme']) ||
          !isset($parsedUrl['host']) ||
          isset($parsedUrl['query']) ||
          isset($parsedUrl['fragment']) ||
          isset($parsedUrl['user']) ||
          isset($parsedUrl['pass']) ||
          (isset($parsedUrl['path']) && $parsedUrl['path'] !== '/')
        ) {
          return ["valid" => false, "value" => $value, "error" => 'Please enter only the domain URL, for example https://cdn.yourdomain.com'];
        }
        return ["valid" => true, "value" => rtrim($value, '/'), "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => "CONFIG_CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN",
  ],

  "NEW_INSTANCE_ENABLED" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Enabled";
      },
      "name" => "Allow all users to create new instances",
      "group" => "Billing",
      "description" => "Controls whether users are allowed to create new instances themselves, or whether this must be done by an administrator. ",
      "required" => false,
      "maxlength" => 8,
      "minlength" => 7,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => false,
    "default" => "Enabled",
    "envFallback" => false,
  ],
  "NEW_INSTANCE_SUSPENDED" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Do not suspend";
      },
      "name" => "Suspend new instances by default",
      "group" => "Billing",
      "description" => "When a new instance is created, whether it should be suspended by default. This can be used to prevent new instances from being created until they have been reviewed by an administrator, or have started a free trial",
      "required" => false,
      "maxlength" => 20,
      "minlength" => 1,
      "options" => ["Do not suspend", "Suspended"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "Do not suspend",
    "envFallback" => false,
  ],
  "NEW_INSTANCE_SUSPENDED_REASON_TYPE" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "other";
      },
      "name" => "Reason for suspending new instances",
      "group" => "Billing",
      "description" => "When a new instance is suspended using the option above, what should AdamRMS prompt the user to do? It could tell them the business has no plan, or prompt them to fix a billing issue using the stripe APIs, or to do something else using the text below.",
      "required" => false,
      "maxlength" => 20,
      "minlength" => 1,
      "options" => ["noplan", "billing", "other"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "other",
    "envFallback" => false,
  ],
  "NEW_INSTANCE_SUSPENDED_REASON" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return "as no subscription has been chosen.";
      },
      "name" => "Suspension reason for new instances",
      "group" => "Billing",
      "description" => "When a new instance is suspended using the option above, what reason should be given to the user? This can be used to explain why their instance is suspended, and what they need to do to get it unsuspended.",
      "required" => false,
      "maxlength" => 180,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => "",
    "envFallback" => false,
  ],
  "STRIPE_KEY" => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Stripe Key",
      "group" => "Billing",
      "description" => "The stripe key to use for stripe billing support. Leave blank to disable stripe billing. Requires permissions for billing portal, prices, sessions and products.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],
  "STRIPE_WEBHOOK_SECRET"  => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Stripe Webhook secret",
      "group" => "Billing",
      "description" => "The secret key to use for stripe webhooks.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],
  "TELEMETRY_MODE" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Standard";
      },
      "name" => "Reduce Telemetry collected",
      "group" => "Telemetry",
      "description" => "What level of telemetry should be collected? When set to limited, this will reduce the amount of information about the installation sent to the Bithell Studios telemetry server, such as the number of assets on the server. More details: https://telemetry.bithell.studio/privacy-and-security",
      "required" => false,
      "maxlength" => 10,
      "minlength" => 5,
      "options" => ["Standard", "Limited"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "Standard",
    "envFallback" => false,
  ],
  "TELEMETRY_SHOW_URL" => [
    "form" => [
      "type" => "select",
      "default" => function () {
        return "Enabled";
      },
      "name" => "Show this installation url in list of installations",
      "group" => "Telemetry",
      "description" => "Should the URL of this installation be shown in a table of installations on the telemetry server? If disabled, the installation is still counted in the public statistics, but its url and notes (set below) are not shown in the list of installations.",
      "required" => false,
      "maxlength" => 10,
      "minlength" => 5,
      "options" => ["Enabled", "Disabled"],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => in_array($value, $options), "value" => $value, "error" => in_array($value, $options) ? '' : "Invalid option selected"];
      }
    ],
    "specialRequest" => true,
    "default" => "Enabled",
    "envFallback" => false,
  ],
  "TELEMETRY_NOTES"  => [
    "form" => [
      "type" => "text",
      "default" => function () {
        return null;
      },
      "name" => "Telemetry Installation Notes",
      "group" => "Telemetry",
      "description" => "A note to show on the public telemetry dashboard to associate with this installation. This could be the name of the main business. This is only shown publicly if the above option (show url) is enabled.",
      "required" => false,
      "maxlength" => 255,
      "minlength" => 0,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => true,
    "default" => false,
    "envFallback" => false,
  ],
  "TELEMETRY_NANOID"  => [
    "form" => [
      "type" => "text",
      "default" => function () {
        $client = new Hidehalo\Nanoid\Client();
        return $client->generateId(21);
      },
      "name" => "Telemetry NanoID",
      "group" => "Telemetry",
      "description" => "ID to associate with this installation, used to identify this installation on the telemetry server. Changing this will create a new installation on the telemetry server. It is not expected that you'd need to change this. You can change the level of telemetry collected in the configuration menu under the \"Reduce Telemetry collected\" option. More details: https://telemetry.bithell.studio/privacy-and-security",
      "required" => true,
      "maxlength" => 21,
      "minlength" => 21,
      "options" => [],
      "verifyMatch" => function ($value, $options) {
        return ["valid" => true, "value" => $value, "error" => ''];
      }
    ],
    "specialRequest" => false, // Has to be false as it's generated, otherwise it wont generate
    "default" => false,
    "envFallback" => false,
  ],
];

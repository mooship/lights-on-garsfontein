# Lights On, Garsfontein?

[![CI](https://github.com/mooship/lights-on-garsfontein/actions/workflows/ci.yml/badge.svg)](https://github.com/mooship/lights-on-garsfontein/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

Shows whether the electricity supply is on in Garsfontein, Pretoria, and keeps an open record of every outage since **17 October 2026**.

**Live at https://garsfontein.timothybrits.co.za** (Afrikaans at `/`, English at `/en/`).

It is measured at one home in Garsfontein Extension 16 (Ward 45, Region 6, City of Tshwane), near Mediclinic Denmar. Extension 16 is supplied by the Garsfontein substation, which is fed from Highlands, which is fed from Njala. The reading covers Extension 16 only.

It is one measuring point, so some streets can differ: parts of the network can be back-fed from another substation, and an outage limited to another street or extension will not appear. It records every interruption, planned or not. It is not a load-shedding schedule and does not predict outages.

A resident of Garsfontein Extension 16 runs it. It is not affiliated with, endorsed by or speaking for the City of Tshwane or Eskom.

The site shows the status as last recorded and for how long, the three most recent outages, with planned outages tagged ("Show all outages" pages through the rest), and then statistics for the last 30 days (compared with the 30 before, once tracked). Weekly and hourly charts open from the outage-patterns disclosure. A labelled alerts action sits under the current status. From 50rem wide the statistics sit in a second column beside the status and the history.

Without a reporting sensor, the status reads "No outage reported" rather than claiming the power is on.

Once known, the statistics also say how much of the period had a live reading ("96% measured"). Time while the sensor was paused, or silent with the power later found on, is not counted as time without power. The other figures, such as `availability`, still count it as on.

The code runs on one Cloudflare Worker with a D1 database, and anyone can run it for their own area.

## Using the data

The outage data (API, CSV and feed) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): credit "Lights On, Garsfontein?" and link to the site. It is provided as is, with no warranty of accuracy. Times are ISO 8601 UTC; local time is SAST (UTC+2, no daylight saving). Please poll no more than once every 30 seconds. A plain-text summary for language models is at [`/llms.txt`](https://garsfontein.timothybrits.co.za/llms.txt). To report a security problem, see [.github/SECURITY.md](.github/SECURITY.md) or [`/.well-known/security.txt`](https://garsfontein.timothybrits.co.za/.well-known/security.txt).

### Show the status on your site

Embed the status badge, in Afrikaans (`/badge.svg`) or English (`/en/badge.svg`):

```html
<a href="https://garsfontein.timothybrits.co.za"><img src="https://garsfontein.timothybrits.co.za/badge.svg" alt="Lights On, Garsfontein?" height="20" style="max-width:100%;height:auto"></a>
```

It words the status as the site does: green for on, red for off, and grey for "No outage reported" whenever no live reading backs the status. Browsers keep their copy for a minute, on top of the short copy at the edge (`STATUS_EDGE_TTL_SECONDS`), so the badge can lag the site by a little over a minute. Its width stays the same whatever the status, so the page around it does not move. Each language has its own path because the edge cache ignores query strings.

### API

| Method and path | Returns | Caching | Limits and access |
| --- | --- | --- | --- |
| `GET /api/status` | `status` (`ON`/`OFF`), `since`, the open `outage`, the five most `recent` outages, `monitored`, `turnstileSiteKey`, `generatedAt` | `no-store` for browsers; 12 s at the edge | Shared 60/min; CORS |
| `GET /api/stats` | Statistics for the last 7, 30 and 365 days and the 30 before ([fields below](#stats-fields)) | `max-age=60` | Shared 60/min; CORS |
| `GET /api/outages` | Every outage, false positives excluded, newest first, as `outages` (each as in `recent`), and `generatedAt` | `no-store` for browsers; 12 s at the edge | Shared 60/min; CORS |
| `GET /api/outages.csv` | Every outage, false positives excluded | `max-age=300` | Shared 60/min; CORS |
| `GET /feed.xml` | Atom feed of the 20 most recent outages, false positives excluded | `max-age=300` | Shared 60/min; CORS |
| `GET /og.png` | Social card; status-neutral | `max-age=60` | None |
| `GET /badge.svg`, `/en/badge.svg` | The status as an image to embed ([Show the status on your site](#show-the-status-on-your-site)) | `max-age=60`; 12 s at the edge | Shared 60/min; CORS |
| `GET /health` (and `HEAD`) | Liveness for uptime monitors: `200` with `{"status":"ok"}`. It answers without touching the database, so it says the Worker is up, not that the sensor is reporting, and it is not counted as a visit or a heartbeat | `no-store` | None |
| `GET /sitemap.xml`, `/robots.txt` | Search engine files | `max-age=3600` | None |
| `POST /api/contact` | The privacy contact address | `no-store` | 5/min; Turnstile |
| `GET /api/push/key` | The public key (`publicKey`, base64url) that a browser subscribes to power alerts with; `404` with `not_configured` while the key is unset | `max-age=86400` | Shared 60/min |
| `POST`/`DELETE /api/push/subscription` | Saves or removes a browser's power alert subscription; `{ "ok": true }` | `no-store` | 5/min |
| `POST /api/heartbeat` | Sensor check-in, with an optional `{ "poweredFor" }` ([Sensor](#sensor)) | `no-store` | `HEARTBEAT_TOKEN` |
| `POST /api/heartbeat/pause` | Pauses outage detection | `no-store` | `HEARTBEAT_TOKEN` |
| `POST /api/telegram` | Telegram's webhook for the owner's bot commands ([Owner alerts on Telegram](#owner-alerts-on-telegram)) | `no-store` | `TELEGRAM_WEBHOOK_SECRET` in `X-Telegram-Bot-Api-Secret-Token` |
| `POST /api/admin/login`, `/logout` | Sets or clears the admin session cookie | `no-store` | Login: Turnstile, 5/min per connection and 30/min site-wide |
| `GET`/`POST /api/admin/outages`, `POST /api/admin/timer` | Manage outages and the punch clock | `no-store` | Session or `ADMIN_API_TOKEN` |

- "Shared 60/min" is one limit per connection across those five endpoints, `GET /api/push/key` and the badges, and only requests the edge cache cannot answer count against it, so readers sharing one address (as on mobile networks) are not refused during an outage; `POST /api/contact` and the push subscription writes each have their own 5/min. IPv6 addresses are counted per /64. Over a limit the API answers `429` with `Retry-After: 60`.
- A `POST` without a bearer token must come from the site itself and carry a JSON body: other sites get `403`, other bodies `415`. Bearer requests (scripts, the sensor) are exempt. A JSON body larger than 16 KB (`MAX_BODY_BYTES` in `worker/lib/http.ts`) gets `413` with `payload_too_large`, bearer or not.
- Every `GET` route also answers `HEAD`, but the edge cache holds `GET` responses only. It is per Cloudflare datacentre. Writes clear it only in the datacentre that handled them; elsewhere the TTL bounds the delay.
- `monitored` is `true` while the sensor's last heartbeat is fresh and it is not paused. When it is `false`, `ON` means only that no outage has been reported.
- Only the admin API exposes an outage's `source`.
- `POST /api/contact` takes `{ "token" }`, a Turnstile token solved for the `contact` action, and answers `200` with `{ "email" }`, or `404` with `not_configured`.
- `POST /api/push/subscription` takes `{ "endpoint", "keys": { "p256dh", "auth" }, "locale" }` from a browser's push subscription and stores exactly those four values, with the time it was first saved; subscribing again with the same `endpoint` replaces the keys and language and keeps that first time. The `endpoint` must be an `https` address on a push service's host (`PUSH_HOSTS` in `worker/routes/push.ts`), or the answer is `400`. So is a `p256dh` that is not a 65-byte uncompressed P-256 point or an `auth` that is not 16 bytes (both base64url), since no alert could ever be encrypted to them. Both answer `{ "ok": true }`; `DELETE` takes `{ "endpoint" }` and answers so whether or not it was stored. Nothing that identifies the visitor is stored beyond the subscription itself.

#### Stats fields

`GET /api/stats` gives the last 7, 30 and 365 days, and the previous 30 days (`null` until tracked). Each window has:

- `hoursOff` (to 0.1 h) and `minutesOff` (to the minute): the time without power.
- `longestMinutes` and `medianMinutes`: the longest and the median outage, `null` without outages.
- `coverage`: the share of the window with a live reading, from 0 to 1, rounded down to four decimals. It is `null` for a window that starts before `coverageSince` (also in the response) or that has no tracked time.

The response also has up to 26 weekly totals with `hoursOff` and `minutesOff`, and `last30ByHour`: the minutes without power in each hour of the day over the last 30 days, in local time, with index 0 at 00:00.

### CSV contract

`GET /api/outages.csv` downloads as `<slug>-outages.csv` (here `lights-on-garsfontein-outages.csv`), one row per outage, oldest first:

```csv
id,start_time_utc,end_time_utc,duration_minutes,planned
```

- `start_time_utc` and `end_time_utc` are ISO 8601 UTC; `end_time_utc` and `duration_minutes` (whole minutes) are empty while an outage is open.
- `planned` is `yes` or `no`.

Columns are never renamed, reordered or reformatted. New columns are only appended, with a note under "Contract changes".

### Contract changes

- 18 October 2026: community confirmations and "still off" reports were removed, with `POST /api/confirm`, `POST /api/still-off`, the `confirmations` field on each outage and CSV column, and `stillOffReports` in the status. Every recorded `confirmations` value was 0.

## Recording outages

Outages come from a heartbeat sensor, the admin punch clock, or both.

### Admin

Sign in at `/admin`. The session cookie (`__Host-admin_session`, `HttpOnly`, `Secure`, `SameSite=Strict`) lasts 30 days after the last visit and never more than 90 days after sign-in. **Punch out** when the power goes off and **Punch in** when it returns; **Log a past outage** adds anything missed. Each outage can be marked **Planned** or **False positive**, closed or deleted. Outages before `trackingSince` can be added for the history and CSV, but statistics count only time from then. Under the punch clock, a line says whether the [sensor](#sensor) is reporting, paused or silent, and since when; the page refreshes it once a minute while it is visible, and when you return to it.

Scripts can use `Authorization: Bearer <ADMIN_API_TOKEN>` instead of a session. Each wrong token counts towards the per-connection sign-in limit, and a connection over it gets `429` instead of `401`. The right token is checked first, so it is still accepted from that connection: the limit only slows guessing, and the token's length is what makes guessing it hopeless. Times need an offset and may be at most five minutes in the future.

```sh
# The power went off ("punch_in" when it returns)
curl -X POST "$SITE_URL/api/admin/timer" \
  -H "Authorization: Bearer $ADMIN_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"action":"punch_out"}'

# Log a past outage (omit endTime to leave it open)
curl -X POST "$SITE_URL/api/admin/outages" \
  -H "Authorization: Bearer $ADMIN_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"action":"create","startTime":"2026-10-17T05:52:00+02:00","endTime":"2026-10-17T11:15:00+02:00","isPlanned":false}'

# List the 50 most recent, then correct one by id
curl "$SITE_URL/api/admin/outages" -H "Authorization: Bearer $ADMIN_API_TOKEN"
curl -X POST "$SITE_URL/api/admin/outages" \
  -H "Authorization: Bearer $ADMIN_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"action":"update","id":3,"endTime":"2026-10-17T11:20:00+02:00"}'
```

`update` also accepts `isPlanned` and `isFalsePositive` (marking an open outage as a false positive closes it); `delete` takes only an `id`, and answers `409` with `alert_sent` for an outage whose "off" [power alert](#power-alerts) has gone out but whose follow-up has not: mark it a false positive instead, which sends the correction. Each listed outage has `dismissedBy`: `"sensor"` when a heartbeat's `poweredFor` showed the power stayed on (see [Sensor](#sensor)), `"admin"` when marked here, and `null` otherwise, including false positives marked before this was recorded. `/admin` tags the sensor's ones. The list also carries `sensor`: the last heartbeat as `lastSeen` and `pausedUntil` (null if never paused), or `null` before the first heartbeat. Keep the URL and token in a git-ignored `.env` (copy `.env.example`).

### Sensor

An always-on device posts to `/api/heartbeat` every minute. Once the last heartbeat is older than `HEARTBEAT_THRESHOLD_MS` (three minutes, in `shared/api.ts`), the status shows `OFF` and the minute cron opens an outage starting at that heartbeat. The next heartbeat closes **every** open outage, punch-clock ones included, since the sensor seeing power means the power is on; if power returned between two cron runs, the gap is still recorded. Heartbeats are refused until `HEARTBEAT_TOKEN` is set. Each instance supports one sensor (`worker/db/schema.ts` keeps a single heartbeat row).

A sensor that knows how long it has had power can say so, which lets the Worker tell a lost connection from a power cut. It posts `{ "poweredFor": <whole seconds> }` as JSON: its uptime, if a power cut restarts it, or how long it has been on its charger. A sensor outage that began since then was only the connection dropping, so the heartbeat marks it as a false positive, which takes it off the site, and records no gap. Other outages end when the power came back, not when the heartbeat arrived. Without a body, a heartbeat vouches only for the moment it is sent. Punch-clock outages are closed but never marked as false positives. The status still shows `OFF` while the sensor is silent, since the Worker cannot tell why until it hears from it again.

A sensor that will be away from its usual supply can pause detection: `POST /api/heartbeat/pause` with `{ "until": "<ISO time with offset>" }`, at most 30 days ahead. Until then no outage opens and `monitored` is `false`, so the status reads only that no outage has been reported; the punch clock still works. Afterwards the silence counts from the pause's end, not the last heartbeat. `{ "until": null }` ends a pause now. The answer is `{ "ok": true, "pausedUntil" }`, with `null` when nothing is paused.

Hardware tips:

- An ESP32 in an enclosure, such as an M5Stack Atom, on a USB charger.
- Plug it into a socket on the grid, not one behind an inverter, UPS or backup supply, or it will never see an outage.
- The ESP32 needs 2.4 GHz Wi-Fi. Put the router on backup power if you can, so the sensor goes quiet only when the grid does.
- If the internet drops while the power stays on, an outage is logged. A sensor that sends `poweredFor` has it marked as a false positive when it reconnects; otherwise mark it yourself.

ESP32 sketch (Arduino IDE, ESP32 Arduino core 3.3 or later), verifying the server against the core's built-in root certificates:

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <esp_timer.h>

const char* WIFI_SSID = "your-wifi";
const char* WIFI_PASS = "your-password";
const char* TOKEN     = "YOUR_TOKEN";
const char* URL       = "https://YOUR_DOMAIN/api/heartbeat";

void setup() {
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    WiFiClientSecure client;
    client.useBuiltinCACertBundle();
    HTTPClient http;
    http.begin(client, URL);
    http.addHeader("Authorization", String("Bearer ") + TOKEN);
    http.addHeader("Content-Type", "application/json");
    // Seconds since boot: a power cut restarts the ESP32, so this is how long it has had power.
    unsigned long poweredFor = esp_timer_get_time() / 1000000;
    http.POST(String("{\"poweredFor\":") + poweredFor + "}");
    http.end();
  } else {
    WiFi.reconnect();
  }
  delay(60 * 1000);
}
```

A Raspberry Pi works too, sending its uptime:

```cron
* * * * * curl -fsS -m 20 -X POST -H "Authorization: Bearer YOUR_TOKEN" -H "Content-Type: application/json" -d "{\"poweredFor\":$(cut -d. -f1 /proc/uptime)}" https://YOUR_DOMAIN/api/heartbeat >/dev/null
```

So does an old Android phone with Termux, but leave out the body (the `Content-Type` and `-d` parts): its battery keeps it running through a power cut, so its uptime says nothing about the power.

A MacBook that stays on its charger works without extra hardware. It posts only while drawing from AC power, so when it falls back to its battery the heartbeats stop and an outage opens, even if the router is on backup power. On the Mac, without cloning:

```sh
curl -fsSL -o /tmp/lights-on.sh https://raw.githubusercontent.com/mooship/lights-on-garsfontein/main/scripts/mac-sensor.sh && sh /tmp/lights-on.sh install https://YOUR_DOMAIN
```

It asks for `HEARTBEAT_TOKEN` (hidden as you paste it, and never on a command line) and keeps it in a file only your account can read. It checks the URL and token with the site before going further, so a mistake fails there and then. It then starts a launch agent that keeps the Mac awake only while it is on the charger. Where the Mac supports it, it also sets `pmset acwake 1`, so a Mac that fell asleep on battery during an outage wakes when the charger comes back and reports again. `uninstall` leaves that setting on; `sudo pmset -a acwake 0` turns it off. Finally it adds a `lights-on` command:

| Command | Does |
| --- | --- |
| `lights-on pause 3h` | Stops reporting for `30m`, `3h`, `2d` and so on, without logging an outage. Use it before you leave with the Mac or charge it somewhere else |
| `lights-on resume` | Reports again now |
| `lights-on status` | Shows whether it is reporting, paused or on battery, when the site last accepted a heartbeat, and the last error if it is newer than that |
| `lights-on update` | Installs the latest version from `main`, keeping the URL and token. It runs whatever is on `main`, so only people you trust should be able to merge |
| `lights-on uninstall` | Removes the agent, the command and the token, and ends any pause on the site |

An install from before `lights-on update` existed is updated by running the latest script once:

```sh
curl -fsSL -o /tmp/lights-on.sh https://raw.githubusercontent.com/mooship/lights-on-garsfontein/main/scripts/mac-sensor.sh && sh /tmp/lights-on.sh update
```

The Mac sends how long it has been on the charger as `poweredFor`, so if the Wi-Fi drops while it stays on the charger, the outage that opens is marked as a false positive once it reconnects. The count starts again whenever it has missed a minute (asleep, or the agent not running), since a power cut could have passed unseen. Keep the lid open, since closing it sleeps the Mac and logs a false outage. The agent runs only while you are logged in, so after a restart, log in again. When it is stopped on the charger (a restart, a macOS update, logging out, or `lights-on update`), it pauses outage detection for 15 minutes (`RESTART_PAUSE_SECONDS` in the script) and its first heartbeat afterwards ends the pause, so a restart logs no outage if you log in within that time. On battery it sends nothing, so an outage still opens. With FileVault on, a restarted Mac waits for your password before anything runs, so a restart nobody logs in to within that time, such as an overnight update, still logs an outage until you do; dismiss it as a false positive in `/admin`. Errors go to `~/Library/Logs/lights-on-heartbeat.log`, each with its time, and the log is cut to its newest 1,000 lines (`LOG_MAX_LINES`).

## Run it for your area

You need Node 24 or newer, pnpm 11 or newer, a Cloudflare account and, optionally, a domain on Cloudflare. `.node-version` selects Node 24 and `packageManager` in `package.json` pins pnpm 12.23.0 for Corepack and Cloudflare Workers Builds.

1. **Fork and clone**, then `pnpm install`.
2. **Edit `site.config.ts`**, the deployment's identity:

   | Field | Meaning |
   | --- | --- |
   | `slug` | Used in file names, such as the CSV download |
   | `url` | Public origin, no trailing slash; must equal `SITE_URL` in `cloudflare.config.ts` |
   | `repo` | Source link, shown in the privacy notice and `llms.txt` |
   | `brand.short`, `brand.full` | Short and full site names |
   | `operator.name` | Responsible party in the privacy notice; provider in structured data |
   | `landmark` | A place near the measuring point that residents recognise, never the exact address |
   | `faultReporting.url` | The utility's official fault-reporting page; check it still works |
   | `dataLicence.name`, `.url` | Licence for the outage data; the code stays MIT |
   | `area` | Name, region, city, province and country, for structured data only |
   | `securityTxtExpires` | When `/.well-known/security.txt` expires, under a year ahead; a test fails 30 days before, so renew it then |
   | `trackingSince` | When records begin, with offset |
   | `coverageSince` | When pause history begins; a window starting earlier has no reading coverage. Set it to `trackingSince` for a new deployment |
   | `timeZone` | IANA zone for displayed dates and times |
   | `utcOffsetMinutes` | Fixed UTC offset for day and week boundaries; daylight saving is not supported |
   | `locales` | Languages; the first is the default, and one entry hides the switch |
   | `intlLocales` | BCP 47 tag per locale, for `Intl` formatting |

3. **Edit the place copy** in `src/i18n/*.ts` (for example `masthead`, `footer.measured`, `footer.operator` and `scope`) and the `<head>` copy in `src/i18n/head.ts`.
4. **Review the prose** in `index.html`, `privacy.html`, `404.html` and `templates/` (`llms.txt`, `site.webmanifest`, `.well-known/security.txt`) that names the area or operator. Config values go in as `%site.<path>%` and the start date as `%since.<locale>%`; the build fails on an unknown placeholder.
5. **Configure Cloudflare**: `cp cloudflare.example.config.ts cloudflare.config.ts` and replace the placeholders (Worker and database names, `pnpm exec cf d1 create`, Turnstile widget and hostnames, `SITE_URL`). Each rate limiter namespace must be unique in your account. Create the queue that power alerts go through once, with `pnpm exec cf queues create lights-on-push`. Set `workersDev` to `false` once a custom domain is live.
6. **Set the secrets** (`cf auth login`, then `pnpm exec cf workers secrets update <NAME>`):

   | Secret | Purpose |
   | --- | --- |
   | `ADMIN_USERNAME` | Admin sign-in name (case-insensitive) |
   | `ADMIN_PASSWORD_HASH` | PBKDF2 hash of a password of at least 12 characters: `pnpm run --silent hash-password \| pnpm exec cf workers secrets update ADMIN_PASSWORD_HASH`. Changing it signs out every session |
   | `TURNSTILE_SECRET_KEY` | The Turnstile widget's secret key |
   | `ADMIN_API_TOKEN` | Optional: bearer token for scripts; generate it with `openssl rand -hex 32` |
   | `HEARTBEAT_TOKEN` | Optional: bearer token for the sensor; generate it with `openssl rand -hex 32` |
   | `VAPID_PRIVATE_KEY` | Optional: the key that signs power alerts, an ECDSA P-256 private key as a one-line JWK: `pnpm run --silent vapid-keys | pnpm exec cf workers secrets update VAPID_PRIVATE_KEY`. The public key is derived from it and served at `GET /api/push/key`; until it is set, that answers `404` and browsers cannot subscribe |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Optional: the owner's private Telegram alerts (see [Owner alerts on Telegram](#owner-alerts-on-telegram)). Until both are set, none are sent |
   | `TELEGRAM_WEBHOOK_SECRET` | Optional: the secret Telegram sends with each command to the bot. Until it is set, `POST /api/telegram` answers `401` |
   | `CONTACT_EMAIL` | Optional: address for privacy requests, revealed on the privacy page only after a Turnstile check. Until it is set, requests go to public GitHub issues |

7. **Deploy.** `pnpm run deploy` builds, applies pending D1 migrations and deploys. With Cloudflare Workers Builds, use `pnpm run build` as the build command and `pnpm run deploy:ci` as the deploy command: migrations run first, so if one fails the previous version stays live.
8. **Regenerate the images**: `pnpm run og` (social card) and `pnpm run icons` (both need `pnpm exec playwright install chromium` once). Edit the `<title>` in `public/favicon.svg` by hand. The colours come from `src/styles/palette.ts`; files that cannot import it keep copies to change with it: `src/styles/privacy.css`, the theme-color metas in `index.html`, `public/favicon*.svg`, and `background_color` and `theme_color` in `templates/site.webmanifest` (JSON, so it cannot carry a note).
9. **Review `privacy.html`** for your jurisdiction. It holds the privacy notice and terms, is written for POPIA and describes this deployment's data handling; `FORKERS` comments mark what to check. Do not use utility or municipal logos, and keep the independence disclaimer.

Two crons run the Worker. Every minute it opens an outage for a silent sensor, then queues the power alerts that are due, for push and for Telegram each at its own delay (an outage that has lasted `ALERT_DELAY_MS` or `TELEGRAM_ALERT_DELAY_MS`, set in `worker/lib/alerts.ts`, and the follow-up to one that was alerted: its return, or its dismissal as a false positive). Every hour it removes expired sessions.

### Power alerts

Visitors can ask their browser for a notification when the power goes off and when it is back. The service worker `templates/sw.js` shows it, and the subscription is stored as described under `POST /api/push/subscription` above.

An outage is alerted once it has lasted `ALERT_DELAY_MS` (`worker/lib/alerts.ts`), counted from when the power went off, so a short dip sends nothing. If it was alerted, its end sends a "back on" alert. If it is instead marked a false positive, by the sensor or an admin, every subscriber gets one calm follow-up ("No outage reported", "The earlier alert … was not confirmed", the status page's own wording) that replaces the "off" alert on screen and never says why. An outage gets one follow-up or the other, never both. While its follow-up is still due, the outage cannot be deleted, since that would leave subscribers with only the "off" alert.

The minute cron puts pages of subscriptions on the `PUSH_QUEUE` queue (`lights-on-push`), and the queue handler sends each page to the push service, retrying transient failures (429, 5xx, network errors, or an error in the Worker itself) up to `PUSH_MAX_ATTEMPTS`. A message that is not delivered within `PUSH_TTL_SECONDS` (`worker/lib/webpush.ts`, one hour) is dropped by the push service, so nobody gets a stale alert hours later. A subscription the push service answers `404` or `410` for is deleted.

`PUSH_QUEUE` and `PUSH_LIMITER` are in `cloudflare.config.ts` and its example config, with separate e2e mode values. `PUSH_LIMITER` is the 5/min limit on the subscription writes. [`privacy.html`](privacy.html) says what a subscription holds and when it is deleted; keep it accurate if that changes.

### Owner alerts on Telegram

The owner can get the same alerts privately, in a chat with their own Telegram bot. They are not for residents. The messages are English and, unlike the public alerts, say how an outage was recorded: a silent sensor reads "No reading from home since 14:05. The power may be off.", because it can also mean a lost connection. The copy is `admin.telegram` in `src/admin/copy.ts`.

To set it up, create a bot with [@BotFather](https://t.me/BotFather) and keep its token. Send the bot `/start`, then open `https://api.telegram.org/bot<token>/getUpdates` and read `message.chat.id`. Set both secrets: `pnpm exec cf workers secrets update TELEGRAM_BOT_TOKEN` and `pnpm exec cf workers secrets update TELEGRAM_CHAT_ID`.

These alerts come sooner than the power alerts above: once an outage has lasted `TELEGRAM_ALERT_DELAY_MS` (`worker/lib/alerts.ts`), counted from when the power went off, where push waits `ALERT_DELAY_MS`. Telegram keeps its own claims (the `telegram_*_alert_at` columns), so a short outage can send you "off" and "back on" while residents hear nothing, and a sensor outage that turns out to be a lost connection sends you "off" and then the false alarm. Each claim puts one Telegram message on `PUSH_QUEUE`, even with no subscribers. An outage cannot be deleted while either channel awaits its follow-up.

The bot takes three commands. `/status` gives the status, the sensor's state and any open outage with how it was recorded; `/pause 3h` pauses outage detection (`30m`, `3h`, `2d`, up to `MAX_PAUSE_MS`), like [`lights-on pause`](#sensor); `/resume` ends a pause. Telegram posts each message to `POST /api/telegram`, which checks `TELEGRAM_WEBHOOK_SECRET`, answers only `TELEGRAM_CHAT_ID`, and replies in the response (`worker/lib/telegram-commands.ts`). To connect it once, generate a value (`openssl rand -hex 32`), set it with `pnpm exec cf workers secrets update TELEGRAM_WEBHOOK_SECRET`, then call the Bot API's `setWebhook` with `url` set to `<site>/api/telegram`, `secret_token` set to the same value and `allowed_updates` set to `["message"]`, and `setMyCommands` with `status`, `pause` and `resume` so they show in Telegram's menu.

`worker/lib/telegram.ts` sends each alert with the Bot API's `sendMessage`, retrying a 429, a 5xx or a network error up to `PUSH_MAX_ATTEMPTS`. Any other error (a wrong token or chat ID) is dropped and logged with Telegram's description; logs never contain the token.

## Extending

| Path | Contents |
| --- | --- |
| `site.config.ts` | Deployment identity (see [Run it for your area](#run-it-for-your-area)) |
| `src/` | SolidJS app: `components/`, `lib/`, `styles/` (colours in `palette.ts`), `banners.ts` |
| `public/` | Static files copied as they are: icons and `_headers` |
| `src/i18n/` | Public copy: one dictionary per language (`af.ts` is the source) and `head.ts` for the `<head>` |
| `src/admin/` | The `/admin` page; its copy is English-only, in `copy.ts`, outside the dictionaries |
| `worker/` | Worker: `index.ts` (security headers, crons), `routes/` (handlers; the route table is in `routes/index.ts`), `lib/` (router, grid, stats, auth, Turnstile), `crons.ts`, `db/schema.ts` |
| `shared/` | Types and constants for both the app and the Worker: `api.ts` (API types, `OUTAGE_SOURCES`, `UTC_OFFSET_MS`, `localDate`), `paths.ts`, `errors.ts`, `locale.ts` (`LOCALES`, `DEFAULT_LOCALE`, `pageLocale`) |
| `build/`, `vite.config.ts` | Build plugins: placeholders, static shell, locale pages and CSS, font preload |
| `index.html`, `privacy.html`, `404.html`, `templates/` | Static pages (`404.html` answers any unknown path with status 404, so the build also writes `admin.html` for `/admin`), `llms.txt`, `site.webmanifest`, `.well-known/security.txt` and `sw.js` (the service worker that only shows power alerts pushed to the browser; it has no fetch handler, so it caches nothing), filled from `site.config.ts` at build time |
| `drizzle/`, `scripts/` | Generated SQL migrations; password hashing, OG card and icon rendering, the MacBook sensor |
| `test/`, `test/node/`, `e2e/`, `bruno/` | Vitest (the Worker in workerd with D1; Node for pure logic and the build), Playwright, the Bruno API collection |

### Adding an endpoint

Add its path to `shared/paths.ts`, put the handler and its route map (keyed by `"METHOD /path"`) in `worker/routes/`, and spread it into `routes` in `worker/routes/index.ts`. A path outside `/api/` also goes in `WORKER_PAGES` and in `assets.runWorkerFirst` in `cloudflare.config.ts` and `cloudflare.example.config.ts`. A new error code goes in `shared/errors.ts`, and its message in `admin.errors` in `src/admin/copy.ts` (the typecheck fails until it has one). Declare guards on the route (`worker/lib/router.ts`): `limiter`, `authorize`, `cors`, `edgeCache` and `purges`. The cross-site and JSON checks on writes apply to every route.

### Adding a language

Add the code to `site.locales` and `intlLocales`, create `src/i18n/<code>.ts` that `satisfies Messages`, register it in `DICTIONARIES` in `src/i18n/index.ts`, and add its `<head>` copy to `src/i18n/head.ts`. Each dictionary's `lang.switchTo` labels the switch to the next locale, in that language. The build writes the page to `/<code>/` with its own canonical and hreflang links. Add a section to `privacy.html`.

### Adding a banner

`BANNERS` in `src/banners.ts` holds short, dated notices. Append an entry with a new, stable `id` (dismissals are remembered by it), `from` and `until` via `zoned('YYYY-MM-DDTHH:mm')` in the configured zone (`until` is exclusive), the `text` and an optional `link`. Copy is required in the default locale, which the others fall back to. Expired entries stop showing on their own; at most one shows at a time, the first active one not yet dismissed.

### Adding an outage source

Extend `OUTAGE_SOURCES` in `shared/api.ts` (the schema's enum follows) and add its label to `source` in `src/admin/copy.ts`. The enum is checked in TypeScript only, so no migration is needed.

### Changing the database

Follow the migration rules in [AGENTS.md](AGENTS.md#hard-rules): the database changes a few seconds before the code, so each migration must work with both.

## Local development

```sh
pnpm install
cp .dev.vars.example .dev.vars   # local test keys; sign in as "admin" / "test-password"
pnpm run db:migrate:local
pnpm run preview                  # preview the built site and Worker locally
```

`cf dev` needs `VAPID_PRIVATE_KEY` in your own `.dev.vars`, so copy it from `.dev.vars.example` as above; without it `GET /api/push/key` answers `404` and power alerts cannot be turned on locally. `pnpm run dev` starts the Vite plugin and the Worker together with hot reload.

| Command | Purpose |
| --- | --- |
| `pnpm run dev` / `dev:worker` | Local Vite and Worker development server |
| `pnpm run build` / `preview` | Build Cloudflare output to `.cloudflare/output/` / preview it locally |
| `pnpm test` / `test:watch` | Vitest, once or in watch mode: the `worker` project (workerd with D1) and the `node` project (`test/node/`); `CHECK_DIST=1` also checks the built assets |
| `pnpm run test:coverage` | Both Vitest projects with Istanbul coverage; fails below 95% for statements, branches, functions or lines (`thresholds` in `vitest.config.ts`) |
| `pnpm run test:e2e` | Playwright against an e2e build served by `vite preview`, with a fresh local database; each run writes `.dev.vars.e2e` from `.dev.vars.example` |
| `pnpm run lighthouse` | Lighthouse CI on an e2e build served by `vite preview`, with a fresh local database. It audits `/`, `/en/` and `/privacy` on the mobile profile, three runs each, asserting the median ([`.github/lighthouserc.cjs`](.github/lighthouserc.cjs)). Needs Chrome |
| `pnpm run test:api` / `test:api:prod` | Bruno, by hand (below) |
| `pnpm run lint` / `lint:fix` / `lint:ci` | Biome: check / fix / check as CI does |
| `pnpm run typecheck` | Type-check the app, Worker, tests and Node scripts; generates the Worker binding types first |
| `pnpm run cf-typegen` | Generate `.cloudflare/types/index.d.ts` (git-ignored) on its own, for an editor that needs it before a typecheck |
| `pnpm run db:generate` | Create a migration after changing `worker/db/schema.ts` |
| `pnpm run db:migrate:local` / `db:migrate:remote` | Apply pending migrations locally / to production |
| `pnpm run hash-password` | Print an `ADMIN_PASSWORD_HASH` value (input hidden) |
| `pnpm run og` / `icons` | Re-render the social card and icons |
| `pnpm run deploy` / `deploy:ci` | Build, migrate and deploy / migrate and deploy |

On commit, Lefthook formats and lints the matching staged files with Biome (writing the fixes) and type-checks them; it never runs tests. `pnpm install` installs the hooks. Run the tests yourself; CI runs them too. CI installs pnpm 12 and runs lint, typecheck, build and both Vitest projects under the coverage gate (including built assets) on Node 24, and e2e on Node 24. A separate job builds the site and runs Lighthouse, which fails the build unless accessibility, best practices and SEO score 100 and performance at least 95 on every audited page.

### API tests (Bruno)

`bruno/` is a [Bruno](https://www.usebruno.com) collection: one request per endpoint, each with assertions. It runs by hand, not in CI. Start a local server with the e2e rate limits and its own database, then run the suite in a second terminal:

```sh
cp .dev.vars.example .dev.vars.e2e   # mode e2e reads this file; pnpm run test:e2e also writes it
cp bruno/.env.example bruno/.env
pnpm run build
pnpm exec cf d1 migrations apply 11111111-1111-4111-8111-111111111111 --local --mode e2e --dir drizzle --persist-to .cloudflare/state
pnpm exec cf dev --mode e2e -- --port 8787
pnpm run test:api
```

- The local suite uses only the test credentials from `.dev.vars.example` and deletes every outage it creates. Each run makes four of the five sign-in attempts allowed per minute, so wait a minute between runs.
- `pnpm run test:api:prod` runs only the `public` folder against the live site, with no credentials. The collection's pre-request script refuses anything but a public `GET` in the `production` environment.

## Contributing

Issues and pull requests are welcome on [GitHub](https://github.com/mooship/lights-on-garsfontein); please open an issue before a larger change. [AGENTS.md](AGENTS.md) has the project's rules: what the site may claim, the palette, spelling and the checks to run. Meet its [definition of done](AGENTS.md#definition-of-done) before opening a pull request.

By contributing, you agree that your contributions are licensed under the MIT licence.

## Licence and credits

Code: [MIT](LICENSE). Outage data: see [Using the data](#using-the-data).

Built with SolidJS, Vite, Vanilla Extract, Cloudflare Workers, D1, Drizzle ORM, Zod, Cloudflare Turnstile, Vitest, Playwright, Biome and Lefthook. Fonts: Public Sans and Barlow Semi Condensed (SIL Open Font License), via Fontsource. Icons: Lucide (ISC).

# Keeping and searching the logs: Loki and Grafana

Docker keeps the log of a container only as long as the container exists, and every deployment replaces it. With this
setup the logs stay for 90 days, can be searched in the browser, and send an email when something breaks. The app works
the same without it, so it can be set up at any time.

What the app logs and what the levels mean: [logging.md](../implementation/logging.md).

## Contents

1. [How it works](#1-how-it-works)
2. [Log drain in Coolify](#2-log-drain-in-coolify)
3. [Loki and Grafana](#3-loki-and-grafana)
4. [Collect the logs of the app](#4-collect-the-logs-of-the-app)
5. [Check](#5-check)
6. [Searching](#6-searching)
7. [Alerts](#7-alerts)
8. [Privacy](#8-privacy)
9. [Maintenance](#9-maintenance)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. How it works

```
App container ──(Docker log driver)──> Fluent Bit ──> Loki ──> Grafana ──> browser
                                       log drain,     stores   search,
                                       from Coolify            alerts
```

- One setup serves all environments of a server. Labels keep them apart: `project`, `environment`, `app` and `level`.
- Fluent Bit unpacks the JSON lines of the app, so every field can be searched. Lines that are no JSON (e.g. of the
  migrations) are kept as text in the field `log`.
- If Loki is down, Fluent Bit keeps the lines in memory and sends them later. If Fluent Bit is down, the app runs on.
- Coolify still shows the log of the running container as before.

**Needs:** a domain for Grafana (`<GRAFANA_DOMAIN>` below) with an A record (and AAAA, if any) to the server, and about
1 GB of free memory. Without load, Loki used about 100 MB and Grafana about 270 MB in a test.

Do the sections in this order: the stack of section 3 needs a network that the log drain creates.

## 2. Log drain in Coolify

A server has one log drain. If it is in use already, ask whoever set it up: this configuration replaces theirs.

1. **Servers** → select the server → **Log Drain** → **Custom FluentBit**
2. Configuration:

   ```ini
   [SERVICE]
       Flush         5
       Daemon        off
       Log_Level     warn
       Parsers_File  parsers.conf

   [INPUT]
       Name               forward
       Buffer_Chunk_Size  1M
       Buffer_Max_Size    6M
       Mem_Buf_Limit      50M

   # Short names for the labels. The first one that exists counts.
   [FILTER]
       Name             modify
       Match            *
       Rename           COOLIFY_PROJECT_NAME      project
       Rename           COOLIFY_ENVIRONMENT_NAME  environment
       Rename           COOLIFY_APP_NAME          app
       Rename           coolify.projectName       project
       Rename           coolify.environmentName   environment
       Rename           coolify.resourceName      app
       Remove_wildcard  coolify.
       Remove_wildcard  COOLIFY_
       Remove           container_id
       Remove           source

   # Turns the JSON lines of the app into fields, leaves other lines alone
   [FILTER]
       Name          parser
       Match         *
       Key_Name      log
       Parser        app_json
       Reserve_Data  On

   [OUTPUT]
       Name         loki
       Match        *
       Host         loki
       Port         3100
       Labels       collector=coolify
       Label_Keys   $project,$environment,$app,$level
       Line_Format  json
       Retry_Limit  20
   ```

3. Custom parser configuration (the second field):

   ```ini
   [PARSER]
       Name    app_json
       Format  json
   ```

4. Save and enable it. Coolify starts the container `coolify-log-drain` and with it the network `log-drains_default`.
   Until Loki runs, its log says that `loki` can't be found. That is expected.

Don't turn other fields of the log into labels, above all not `actorId` or `ip`: Loki stores every combination of labels
separately and becomes slow. Searching a field works without a label.

## 3. Loki and Grafana

1. **Own network:** **Servers** → server → **Destinations** → **Add**, name `logs`, network `logs-network`. Loki has no
   login of its own: in the shared network `coolify`, the containers of all other projects could read the logs.
2. **Project:** create a project `Logs`. In it: **New Resource** → **Docker Compose Empty**, with the destination
   `logs`. Insert:

   ```yaml
   services:
     loki:
       image: grafana/loki:3
       command: -config.file=/etc/loki/config.yaml
       configs:
         - source: loki-config
           target: /etc/loki/config.yaml
           uid: "10001"
           gid: "10001"
           mode: 0644
       volumes:
         - loki-data:/loki
       networks:
         internal:
         log-drains:
           aliases:
             - loki
       healthcheck:
         test: ["CMD", "/usr/bin/loki", "-health"]
         interval: 30s
         timeout: 5s
         retries: 5
         start_period: 30s
       restart: unless-stopped

     grafana:
       image: grafana/grafana:13.4
       environment:
         GF_SERVER_ROOT_URL: https://<GRAFANA_DOMAIN>
         GF_SECURITY_ADMIN_PASSWORD: ${SERVICE_PASSWORD_GRAFANA}
         GF_ANALYTICS_REPORTING_ENABLED: "false"
         GF_ANALYTICS_CHECK_FOR_UPDATES: "false"
         GF_ANALYTICS_CHECK_FOR_PLUGIN_UPDATES: "false"
       configs:
         - source: grafana-datasource
           target: /etc/grafana/provisioning/datasources/loki.yaml
           mode: 0644
       volumes:
         - grafana-data:/var/lib/grafana
       networks:
         - internal
       labels:
         - traefik.docker.network=logs-network
         - traefik.http.services.grafana.loadbalancer.server.port=3000
       depends_on:
         - loki
       restart: unless-stopped

   volumes:
     loki-data:
     grafana-data:

   networks:
     internal:
     log-drains:
       name: log-drains_default
       external: true

   configs:
     grafana-datasource:
       content: |
         apiVersion: 1
         datasources:
           - name: Loki
             uid: loki
             type: loki
             access: proxy
             url: http://loki:3100
             isDefault: true
     loki-config:
       content: |
         auth_enabled: false
         server:
           http_listen_port: 3100
           log_level: warn
         common:
           instance_addr: 127.0.0.1
           path_prefix: /loki
           replication_factor: 1
           storage:
             filesystem:
               chunks_directory: /loki/chunks
               rules_directory: /loki/rules
           ring:
             kvstore:
               store: inmemory
         schema_config:
           configs:
             - from: 2026-01-01
               store: tsdb
               object_store: filesystem
               schema: v13
               index:
                 prefix: index_
                 period: 24h
         limits_config:
           retention_period: 90d
         compactor:
           working_directory: /loki/compactor
           retention_enabled: true
           delete_request_store: filesystem
         analytics:
           reporting_enabled: false
   ```

3. In the settings of the stack, enable **Connect to Predefined Network**. Without it, the reverse proxy doesn't reach
   Grafana.
4. In the settings of the service `grafana`, enter the domain `https://<GRAFANA_DOMAIN>:3000`. The port tells Coolify
   where Grafana listens in the container; the address in the browser has none. **Loki gets no domain.**
5. **Deploy**, then log in at `https://<GRAFANA_DOMAIN>` as `admin`. Coolify generated the password: it is in the
   environment variables of the stack as `SERVICE_PASSWORD_GRAFANA`. It only counts at the first start; change it in
   Grafana afterwards and keep the new one in the password manager.

Good to know:

- **No `ports:`** in the file. Docker would open the port to the internet, past the firewall and without https.
- **The configuration is in the compose file**, not in files on the server: Coolify changes the owner of files below
  `/data/coolify` on updates, and Loki could then no longer read its own. To change something, edit the file in Coolify
  and redeploy.
- **`delete_request_store`** is required as soon as `retention_enabled` is on: Loki doesn't start without it.
- **The volume `loki-data` holds the logs.** Whoever deletes the stack together with its volumes deletes them.

## 4. Collect the logs of the app

Start with staging, do section 5, then repeat this for production.

1. Coolify → application → **Advanced** → enable **Drain Logs**
2. **Redeploy** the application. A restart is not enough: Docker sets where the log goes when it creates the container.

**Not for the database:** when a statement fails, PostgreSQL can write its values to the log, and these are names and
addresses of volunteers. The app reports database errors itself, without the values.

## 5. Check

In Grafana: **Explore** → data source **Loki**.

- [ ] **Connections** → **Data sources** → **Loki** → **Test** says that the connection works
- [ ] The label browser shows `project`, `environment`, `app` and `level`. Coolify derives the values from the names of
      the project, environment and application. Note down those of the app: they are `<ENV>` and `<APP>` below.
- [ ] `{app="<APP>", environment="<ENV>"}` shows the lines of the last deployment, with `SERVER_STARTED`
- [ ] Run the scheduled task `cleanup-signups` once: `JOB_FINISHED` appears after a few seconds
- [ ] **Redeploy the app: the lines from before are still there**
- [ ] Redeploy the stack `Logs`: the lines are still there, too
- [ ] `https://<GRAFANA_DOMAIN>` shows nothing but the login in a private window

**If a label is missing:** older versions of Coolify don't pass them on. Update Coolify, or add the variables
`COOLIFY_PROJECT_NAME`, `COOLIFY_ENVIRONMENT_NAME` and `COOLIFY_APP_NAME` to the application by hand and redeploy it.

## 6. Searching

A search starts with labels in braces, which are fast. `| json` then opens the fields of the line. Always set the time
range (top right).

| Question | Search |
|---|---|
| What is broken? | `{app="<APP>", environment="<ENV>", level="error"}` |
| What should I look at? | `{app="<APP>", environment="<ENV>", level=~"error\|warn"}` |
| Did the scheduled tasks run? | `{app="<APP>", environment="<ENV>"} \| json \| event=~"JOB_.*"` |
| Who exported data? | `{app="<APP>", environment="<ENV>"} \| json \| event=~"EXPORT_.*"` |
| Who changed what? | `{app="<APP>", environment="<ENV>"} \| json \| audit="true"` |
| What did one account do? | `{app="<APP>", environment="<ENV>"} \| json \| actorId="<ACCOUNT_ID>"` |
| Is somebody guessing passwords? | `{app="<APP>", environment="<ENV>"} \| json \| event=~"LOGIN_FAILED\|LOGIN_LOCKED"` |
| What did the migrations print? | `{app="<APP>", environment="<ENV>", level=""}` |
| Which events are the most frequent? | `topk(10, sum by (event) (count_over_time({app="<APP>", environment="<ENV>"} \| json \| event!="" [24h])))` |

Copy the searches from the rendered page: in the source of this table, `|` is written as `\|`.

To read only a part of each line, add for example `| line_format "{{.event}} {{.route}}"`.

## 7. Alerts

Grafana needs a mail server for alerts. Add to `environment` of the service `grafana`, with the values as variables in
Coolify, and redeploy:

```yaml
GF_SMTP_ENABLED: "true"
GF_SMTP_HOST: ${GRAFANA_SMTP_HOST} # with port, e.g. smtp.example.org:587
GF_SMTP_USER: ${GRAFANA_SMTP_USER}
GF_SMTP_PASSWORD: ${GRAFANA_SMTP_PASSWORD}
GF_SMTP_FROM_ADDRESS: ${GRAFANA_SMTP_FROM}
```

Best use another mail server than the app: if the app's one fails, the alert about it has to arrive.

1. **Alerting** → **Contact points**: enter the addresses and send a test. Then make it the default under
   **Notification policies**.
2. **Alerting** → **Alert rules** → **New alert rule**, once per row, for production only. Condition: the value is
   above 0.

| Rule | Search | Check every |
|---|---|---|
| Errors in the app | `sum(count_over_time({app="<APP>", environment="<ENV>", level="error"}[15m]))` | 5 minutes |
| `cleanup-signups` didn't run | `absent_over_time({app="<APP>", environment="<ENV>"} \| json \| event="JOB_FINISHED" \| job="cleanup-signups" [3h])` | 15 minutes |
| `send-reminders` didn't run | the same with `job="send-reminders"` and `[26h]` | 1 hour |
| `daily-summary` didn't run | the same with `job="daily-summary"` and `[26h]` | 1 hour |
| `cleanup-accounts` didn't run | the same with `job="cleanup-accounts"` and `[26h]` | 1 hour |

In every rule, set **Alert state if no data** to **Normal**: these searches return nothing when all is well. Leave the
state for errors on **Error**, so that you hear about it when Loki is down.

The rules about the tasks matter for the GDPR: `cleanup-signups` deletes the data of volunteers. They report at once if
a task has not run since the logs are collected, so create them a day later.

If the whole server is down, Grafana is down with it. That needs a check from outside, e.g. of `/api/health`.

## 8. Privacy

The lines have no names, email addresses or phone numbers, but they are not anonymous: they contain account IDs, and for
logins IP addresses ([what is logged](../implementation/logging.md#personal-data-and-secrets)).

- **Retention:** Loki deletes everything after 90 days (`retention_period`). So it is only possible to find out who
  exported or changed something for 90 days. The privacy policy names the same period, in German and English: change
  both together. **Before collecting the logs of production, agree on it with the data protection officer.**
- **Access:** only the people who run the server get a Grafana account, everyone their own. Remove it when somebody leaves.
- **No other copies:** don't send the logs to a service outside of the server, and share single lines rather than exports.

## 9. Maintenance

| When | Task |
|---|---|
| monthly | **Pull the images again and redeploy** the stack: `grafana/loki:3` and `grafana/grafana:13.4` get security fixes under the same tag. |
| by early 2028 | Switch to a newer Grafana. 13.4 is supported until 2028-03-08 ([endoflife.date](https://endoflife.date/grafana)). Go to the last release of a major version before the next one. |
| with a new major version of Loki | Read its upgrade guide first. Never change the existing entry in `schema_config`, otherwise the old logs can't be read; a new schema is a second entry with a date in the future. |
| now and then | Disk space: `docker system df -v` lists the size of the volumes. |

The [monthly end-of-life check](image-maintenance.md#5-monthly-end-of-life-check) doesn't cover these images, because
they belong to the server and not to the app.

There is no backup of the logs. Alert rules and accounts are in the volume `grafana-data`.

## 10. Troubleshooting

| Symptom | Cause / solution |
|---|---|
| The stack doesn't start: network `log-drains_default` not found | The log drain has never run: [section 2](#2-log-drain-in-coolify). |
| No lines at all | Look at the log of the drain on the server: `docker logs --tail 50 coolify-log-drain`. If `loki` can't be found, check that the stack runs, then switch the log drain off and on. |
| No lines of one application | **Drain Logs** is off, or it wasn't redeployed since. `docker inspect -f '{{.HostConfig.LogConfig.Type}}' <container>` must say `fluentd`. |
| Lines are there, but without `level` and fields | The parser configuration or the line `Parsers_File` is missing ([section 2](#2-log-drain-in-coolify)). |
| Loki keeps restarting | Read its log in Coolify; mostly a mistake in the configuration. The image has no shell, so the terminal doesn't work. |
| Grafana doesn't open (404 or 504) | "Connect to Predefined Network" is off, the label `traefik.docker.network` doesn't name the network of the destination, or the domain has no `:3000` in Coolify. |
| Password of Grafana lost | Terminal of the service `grafana`: `grafana cli admin reset-admin-password <new password>` |
| A gap in the logs | Loki was down for longer than Fluent Bit tries again, or the log drain itself was restarted: it keeps waiting lines only in memory. |

# Deployment guide: Hetzner production server

> **Note:** This guide describes an older setup with systemd and Nginx. Production now runs as a Docker container on Coolify – the authoritative guide is [`docs/deployment/coolify-deployment.md`](deployment/coolify-deployment.md). **Never run `npx prisma db seed` on a production database:** the seed creates demo accounts with publicly known passwords.

Step-by-step guide for deploying the action coordination platform on a Hetzner Cloud server.

---

## Table of contents

1. [Server requirements](#1-server-requirements)
2. [Set up server access](#2-set-up-server-access)
3. [Prepare the system](#3-prepare-the-system)
4. [Set up the database](#4-set-up-the-database)
5. [App user and repository](#5-app-user-and-repository)
6. [Configure environment variables](#6-configure-environment-variables)
7. [Migrate and set up the database](#7-migrate-and-set-up-the-database)
8. [Build the application](#8-build-the-application)
9. [Set up the systemd service](#9-set-up-the-systemd-service)
10. [Set up the Nginx reverse proxy](#10-set-up-the-nginx-reverse-proxy)
11. [SSL certificate (Let's Encrypt)](#11-ssl-certificate-lets-encrypt)
12. [Configure the firewall](#12-configure-the-firewall)
13. [Set up cron jobs](#13-set-up-cron-jobs)
14. [Set up database backups](#14-set-up-database-backups)
15. [Finish the deployment](#15-finish-the-deployment)
16. [Deploy updates](#16-deploy-updates)
17. [Automated deploy script](#17-automated-deploy-script)
18. [Monitoring and logs](#18-monitoring-and-logs)
19. [Troubleshooting](#19-troubleshooting)

---

## 1. Server requirements

| Property | Value |
|---|---|
| **Hetzner Cloud type** | CX22 (2 vCPU, 4 GB RAM) or larger |
| **Operating system** | Ubuntu 24.04 LTS |
| **Domain** | e.g. `aktionen.gruene-mitte.de` |
| **DNS** | Point the domain's A record to the server IP |

Before you begin: make sure the **A record** of your domain already points to the IP address of the new server. DNS propagation can take up to 24 hours, but Let's Encrypt needs a reachable DNS entry.

---

## 2. Set up server access

When creating the Hetzner server, add an SSH key or note down the root password.

```bash
# Connect to the server
ssh root@<SERVER-IP>
```

Secure SSH access (optional, recommended):

```bash
# Add your own SSH key (if not already done when creating the server)
ssh-copy-id root@<SERVER-IP>

# Disable root login by password (only if an SSH key is set!)
sed -i 's/#PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart ssh
```

---

## 3. Prepare the system

Run all of the following commands as `root`.

### Update the system

```bash
apt update && apt upgrade -y
```

### Install Node.js 22 LTS

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs

# Check the version (should print 22.x)
node --version
npm --version
```

### Install PostgreSQL 16

```bash
apt install -y postgresql postgresql-contrib

# Check the status
systemctl status postgresql
```

### Install Nginx and Certbot

```bash
apt install -y nginx certbot python3-certbot-nginx

# Check the status
systemctl status nginx
```

### Install Git

```bash
apt install -y git
```

---

## 4. Set up the database

```bash
# Open the PostgreSQL shell
sudo -u postgres psql
```

Run the following commands in the PostgreSQL shell — **change the password!**

```sql
CREATE USER gruene WITH PASSWORD 'YOUR_SECURE_PASSWORD';
CREATE DATABASE gruene_aktionen OWNER gruene;
GRANT ALL PRIVILEGES ON DATABASE gruene_aktionen TO gruene;
\q
```

Test the connection:

```bash
psql -U gruene -h localhost -d gruene_aktionen
# Exit with \q
```

---

## 5. App user and repository

### Create the app user

```bash
# As root
adduser --disabled-password --gecos "" gruene
```

### Clone the repository

```bash
# Switch to the app user
su - gruene

# Clone the repository (adjust the URL)
git clone <REPOSITORY-URL> ~/app
cd ~/app

# Install dependencies
npm ci --production=false
```

---

## 6. Configure environment variables

```bash
# As user gruene, in the directory ~/app
nano ~/app/.env
```

Enter the following variables — **replace all placeholders!**

```env
# Database
DATABASE_URL=postgresql://gruene:YOUR_SECURE_PASSWORD@localhost:5432/gruene_aktionen

# NextAuth
NEXTAUTH_SECRET=YOUR_NEXTAUTH_SECRET
NEXTAUTH_URL=https://aktionen.gruene-mitte.de
AUTH_TRUST_HOST=true

# SMTP email
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=aktionen@gruene-mitte.de
SMTP_PASSWORD=YOUR_SMTP_PASSWORD
EMAIL_FROM=aktionen@gruene-mitte.de
EMAIL_FROM_NAME=Kreisvorstand B90/GRÜNE Berlin-Mitte

# Cron job protection
CRON_SECRET=YOUR_CRON_SECRET

# Runtime environment
NODE_ENV=production

# ── Chapter configuration ────────────────────────────────────────────
# All values are optional (defaults: BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte).
# For other chapters, set the matching values.

# Organization & branding
NEXT_PUBLIC_ORG_SHORT_NAME="B90/GRÜNE Berlin-Mitte"
NEXT_PUBLIC_ORG_FULL_NAME="BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte"
ORG_LEGAL_NAME="BÜNDNIS 90/DIE GRÜNEN Kreisverband Berlin-Mitte"
ORG_RESPONSIBLE="Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte"
ORG_SUBTITLE="Kreisvorstand"

# Contact & website
CONTACT_EMAIL=info@gruene-mitte.de
WEBSITE_URL=www.gruene-mitte.de
IMPRINT_URL=https://gruene-mitte.de/impressum

# Address
ADDRESS_STREET="Tegeler Straße 31"
ADDRESS_POSTAL_CODE=13353
ADDRESS_CITY=Berlin

# Data protection officer
DPO_NAME="SCO-CON:SULT"
DPO_STREET="Hauptstraße 27"
DPO_POSTAL_CODE=53604
DPO_CITY="Bad Honnef"
DPO_EMAIL=datenschutz@gruene-berlin.de
DPO_PHONE="02224/988290"

# Supervisory authority (adjust for your federal state!)
SUPERVISORY_AUTHORITY_NAME="Berliner Beauftragte für Datenschutz und Informationsfreiheit"
SUPERVISORY_AUTHORITY_STREET="Alt-Moabit 59–61"
SUPERVISORY_AUTHORITY_POSTAL_CODE=10555
SUPERVISORY_AUTHORITY_CITY=Berlin
SUPERVISORY_AUTHORITY_PHONE="030 / 138 89-0"
SUPERVISORY_AUTHORITY_EMAIL=mailbox@datenschutz-berlin.de
SUPERVISORY_AUTHORITY_URL=https://www.datenschutz-berlin.de

# Processor (hosting)
HOSTING_PROVIDER="Hetzner Online GmbH"
HOSTING_ADDRESS="Industriestr. 25, 91710 Gunzenhausen"
HOSTING_LOCATION=Deutschland
HOSTING_PRIVACY_URL=https://www.hetzner.com/de/legal/privacy-policy

# Processor (email)
EMAIL_PROVIDER="Verdigado eG"
EMAIL_PROVIDER_PRIVACY_URL=https://www.verdigado.com/datenschutz

# Other
PRIVACY_POLICY_DATE="März 2026"
ACCOUNT_DELETION_DATE="31. Oktober 2026"

# Districts (JSON array; if not set, 7 Berlin-Mitte districts are used as the default)
# DISTRICTS_JSON='[{"number":1,"name":"Wahlkreis 1"},{"number":2,"name":"Wahlkreis 2"}]'
```

> **Note for other chapters:** The values in the "Chapter configuration" section control the entire branding — UI texts, email header and footer, privacy policy and imprint. The supervisory authority (`SUPERVISORY_AUTHORITY_*`) differs by federal state and must be adjusted accordingly.

### Generate secrets

Generate new, random values for `NEXTAUTH_SECRET` and `CRON_SECRET`:

```bash
# NEXTAUTH_SECRET (at least 32 characters, Base64)
openssl rand -base64 32

# CRON_SECRET (hex string)
openssl rand -hex 16
```

Enter the output directly into the `.env` file.

### Secure the .env file

```bash
chmod 600 ~/app/.env
```

---

## 7. Migrate and set up the database

> **Prerequisite:** The `prisma/migrations/` directory must be included in the repository. It contains the initial migration that creates all tables. Without this directory, `prisma migrate deploy` does nothing.

```bash
# As user gruene, in the directory ~/app
cd ~/app

# Run migrations (creates all tables)
npx prisma migrate deploy

# Initial setup: districts, one team each and the first admin account
# (password at least 12 characters; remove the variables from the shell afterwards)
BOOTSTRAP_ADMIN_EMAIL=admin@example.org \
BOOTSTRAP_ADMIN_PASSWORD='<long password>' \
npm run db:bootstrap
```

> **Important:** Don't use `npx prisma db seed` – the seed is only for local development and creates demo accounts with known passwords (`admin1234`, `expert1234`).

---

## 8. Build the application

```bash
# As user gruene, in the directory ~/app
npm run build
```

The build takes a few minutes. The result is in the `.next/` directory.

---

## 9. Set up the systemd service

Switch back to root:

```bash
exit  # back to root
```

Create the service unit file:

```bash
cat > /etc/systemd/system/gruene-aktionen.service << 'EOF'
[Unit]
Description=Grüne Aktionskoordination
After=network.target postgresql.service

[Service]
Type=simple
User=gruene
WorkingDirectory=/home/gruene/app
ExecStart=/usr/bin/npm start
Restart=on-failure
RestartSec=5
Environment=NODE_ENV=production
Environment=PORT=3000

[Install]
WantedBy=multi-user.target
EOF
```

Enable and start the service:

```bash
systemctl daemon-reload
systemctl enable gruene-aktionen
systemctl start gruene-aktionen

# Check the status
systemctl status gruene-aktionen

# Follow the logs live
journalctl -u gruene-aktionen -f
```

The app should now be reachable internally at `http://127.0.0.1:3000`.

---

## 10. Set up the Nginx reverse proxy

```bash
cat > /etc/nginx/sites-available/gruene-aktionen << 'NGINX'
server {
    listen 80;
    server_name aktionen.gruene-mitte.de;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;
    }

    client_max_body_size 10M;
}
NGINX

# Enable the site
ln -s /etc/nginx/sites-available/gruene-aktionen /etc/nginx/sites-enabled/

# Disable the default site
rm -f /etc/nginx/sites-enabled/default

# Check the configuration and reload Nginx
nginx -t && systemctl reload nginx
```

---

## 11. SSL certificate (Let's Encrypt)

> Prerequisite: The DNS A record must already point to the server.

```bash
certbot --nginx -d aktionen.gruene-mitte.de
```

Certbot asks for an email address for expiry notifications and whether HTTP requests should be redirected to HTTPS (recommended: **Yes**).

After the certificate has been issued, test automatic renewal:

```bash
certbot renew --dry-run
```

Automatic renewal via a systemd timer is already active after the Certbot installation:

```bash
systemctl status certbot.timer
```

---

## 12. Configure the firewall

```bash
# Allow SSH (important: don't forget!)
ufw allow OpenSSH

# Allow HTTP and HTTPS
ufw allow 'Nginx Full'

# Enable the firewall
ufw enable

# Check the status
ufw status
```

---

## 13. Set up cron jobs

Three cron jobs are required. All of them call protected API endpoints with the `CRON_SECRET`.

```bash
# As root
crontab -e
```

Add the following lines — **enter the CRON_SECRET from the `.env` file!**

```cron
# Daily summary email (21:00)
0 21 * * * curl -s -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" http://127.0.0.1:3000/api/cron/daily-summary > /dev/null 2>&1

# Delete signup data 72h after the action ends (hourly)
0 * * * * curl -s -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" http://127.0.0.1:3000/api/cron/cleanup-signups > /dev/null 2>&1

# Volunteer accounts unused for 12 months: notice, reminder, deletion (daily)
0 8 * * * curl -s -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" http://127.0.0.1:3000/api/cron/cleanup-accounts > /dev/null 2>&1

# Reminder emails to signed-up volunteers – evening before the action (17:00 UTC = 19:00 CEST / 18:00 CET)
0 17 * * * curl -s -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" http://127.0.0.1:3000/api/cron/send-reminders > /dev/null 2>&1
```

---

## 14. Set up database backups

### Create the backup script

```bash
cat > /home/gruene/backup.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/home/gruene/backups"
mkdir -p "$BACKUP_DIR"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

pg_dump -U gruene -h localhost gruene_aktionen | gzip > "$BACKUP_DIR/gruene_aktionen_$TIMESTAMP.sql.gz"

# Delete backups older than 30 days
find "$BACKUP_DIR" -name "*.sql.gz" -mtime +30 -delete

echo "$(date): Backup created: $BACKUP_DIR/gruene_aktionen_$TIMESTAMP.sql.gz"
EOF

chmod +x /home/gruene/backup.sh
chown gruene:gruene /home/gruene/backup.sh
```

Test the backup script:

```bash
su - gruene -c "/home/gruene/backup.sh"
ls -lh /home/gruene/backups/
```

### Set up the daily backup cron job (03:00)

```bash
# Set the crontab for user gruene
echo "0 3 * * * /home/gruene/backup.sh >> /home/gruene/backup.log 2>&1" | crontab -u gruene -
```

### Restore a backup

```bash
# Unpack and import the backup
gunzip -c /home/gruene/backups/gruene_aktionen_YYYYMMDD_HHMMSS.sql.gz | psql -U gruene -h localhost gruene_aktionen
```

---

## 15. Finish the deployment

### Checklist

- [ ] App is running: `systemctl status gruene-aktionen` shows `active (running)`
- [ ] HTTPS reachable: `https://aktionen.gruene-mitte.de` opens the app
- [ ] Login works
- [ ] Admin account created with `npm run db:bootstrap` (no seed, no demo accounts in the database)
- [ ] **Chapter configuration adjusted** (org name, address, DPO, supervisory authority, districts set in `.env`)
- [ ] Privacy policy and imprint checked in the browser (correct org data)
- [ ] Email sending tested (make a test signup)
- [ ] Backup script tested
- [ ] Cron job for daily emails active
- [ ] Cron job for reminder emails active (0 17 * * *)

### Change passwords

Every login needs a link from an email plus the password. If emails don't arrive, `npm run db:login-link -- <email>` prints a link. Passwords that an admin sets under `/manage/users` must be changed at the next login.

---

## 16. Deploy updates

```bash
# As user gruene
su - gruene
cd ~/app

# Fetch the current code
git pull origin main

# Update dependencies
npm ci --production=false

# Run database migrations (if there are new ones)
npx prisma migrate deploy

# Rebuild
npm run build

# Restart the service (as root)
exit
systemctl restart gruene-aktionen

# Check the logs
journalctl -u gruene-aktionen -f
```

---

## 17. Automated deploy script

For more convenient updates, create a deploy script:

```bash
cat > /home/gruene/deploy.sh << 'EOF'
#!/bin/bash
set -e

APP_DIR="/home/gruene/app"
SERVICE="gruene-aktionen"

echo "$(date): Deployment started..."

cd "$APP_DIR"

git pull origin main
npm ci --production=false
npx prisma migrate deploy
npm run build

sudo systemctl restart "$SERVICE"

echo "$(date): Deployment finished."
echo "Status:"
sudo systemctl status "$SERVICE" --no-pager
EOF

chmod +x /home/gruene/deploy.sh
```

So that `gruene` may restart the service, set up sudo permission:

```bash
# As root
echo "gruene ALL=(root) NOPASSWD: /bin/systemctl restart gruene-aktionen, /bin/systemctl status gruene-aktionen" \
  > /etc/sudoers.d/gruene-aktionen
chmod 440 /etc/sudoers.d/gruene-aktionen
```

Run the deployment:

```bash
su - gruene -c "/home/gruene/deploy.sh"
```

---

## 18. Monitoring and logs

### App logs

```bash
# Follow live logs
journalctl -u gruene-aktionen -f

# Last 100 lines
journalctl -u gruene-aktionen -n 100

# Logs since today
journalctl -u gruene-aktionen --since today
```

### Nginx logs

```bash
# Access log
tail -f /var/log/nginx/access.log

# Error log
tail -f /var/log/nginx/error.log
```

### PostgreSQL logs

```bash
tail -f /var/log/postgresql/postgresql-16-main.log
```

### System resources

```bash
# Check the load
htop

# Disk space
df -h

# Backup directory
du -sh /home/gruene/backups/
```

---

## 19. Troubleshooting

### App does not start

```bash
# Check the logs
journalctl -u gruene-aktionen -n 50

# Common causes:
# - .env is missing or contains errors
# - Database connection fails
# - Build is missing (npm run build not run)
# - Port 3000 is in use

# Check which process uses the port
ss -tlnp | grep 3000
```

### Database connection fails

```bash
# PostgreSQL status
systemctl status postgresql

# Test the connection manually
psql -U gruene -h localhost -d gruene_aktionen -c "SELECT 1;"

# Common causes:
# - Wrong password in DATABASE_URL
# - PostgreSQL is not running
# - pg_hba.conf does not allow a local connection by password
```

### Nginx returns 502 Bad Gateway

```bash
# Is the app process running?
systemctl status gruene-aktionen

# Is the app reachable internally?
curl -s http://127.0.0.1:3000 | head -20

# Test the Nginx configuration
nginx -t
```

### SSL certificate cannot be issued

```bash
# Check DNS resolution (must return the server IP)
dig aktionen.gruene-mitte.de

# Is port 80 reachable? (Certbot needs HTTP for validation)
ufw status
curl -I http://aktionen.gruene-mitte.de

# Certbot log
journalctl -u certbot
```

### Emails are not sent

```bash
# Test the SMTP connection manually
openssl s_client -connect smtp.example.com:587 -starttls smtp

# Check the app logs for email errors
journalctl -u gruene-aktionen | grep -i "email\|smtp\|mail"
```

---

## Reference: environment variables

### Infrastructure

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://gruene:pass@localhost:5432/gruene_aktionen` |
| `NEXTAUTH_SECRET` | Secret key for JWT signing (at least 32 characters) | `openssl rand -base64 32` |
| `NEXTAUTH_URL` | Public URL of the app (with https://) | `https://aktionen.gruene-mitte.de` |
| `AUTH_TRUST_HOST` | Must be set to `true`, because the app runs behind Nginx | `true` |
| `SMTP_HOST` | SMTP server hostname; required, because every login starts with an email | `smtp.example.com` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_SECURE` | TLS from the start of the connection (port 465) | `false` |
| `SMTP_USER` | SMTP username | `aktionen@gruene-mitte.de` |
| `SMTP_PASSWORD` | SMTP password | — |
| `EMAIL_FROM` | Sender email address | `aktionen@gruene-mitte.de` |
| `EMAIL_FROM_NAME` | Sender display name | `Kreisvorstand B90/GRÜNE Berlin-Mitte` |
| `CRON_SECRET` | Bearer token for the cron API endpoint | `openssl rand -hex 16` |
| `NODE_ENV` | Runtime environment | `production` |

### Chapter configuration (all optional, defaults: Berlin-Mitte)

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_ORG_SHORT_NAME` | Short name of the organization (appears in the UI) |
| `NEXT_PUBLIC_ORG_FULL_NAME` | Full name of the organization |
| `ORG_LEGAL_NAME` | Legal name (for the privacy policy and imprint) |
| `ORG_RESPONSIBLE` | Responsible person or role |
| `ORG_SUBTITLE` | Subtitle (email header) |
| `CONTACT_EMAIL` | Main contact address |
| `WEBSITE_URL` | Website of the chapter |
| `IMPRINT_URL` | Link to the imprint page |
| `ADDRESS_STREET` | Street and house number |
| `ADDRESS_POSTAL_CODE` | Postal code |
| `ADDRESS_CITY` | City |
| `DPO_NAME` | Name or organization of the data protection officer |
| `DPO_STREET` | Street and house number of the DPO |
| `DPO_POSTAL_CODE` | Postal code of the DPO |
| `DPO_CITY` | City of the DPO |
| `DPO_EMAIL` | Email address of the DPO |
| `DPO_PHONE` | Phone number of the DPO |
| `SUPERVISORY_AUTHORITY_NAME` | Name of the responsible data protection supervisory authority |
| `SUPERVISORY_AUTHORITY_STREET` | Street and house number of the supervisory authority |
| `SUPERVISORY_AUTHORITY_POSTAL_CODE` | Postal code of the supervisory authority |
| `SUPERVISORY_AUTHORITY_CITY` | City of the supervisory authority |
| `SUPERVISORY_AUTHORITY_PHONE` | Phone number of the supervisory authority |
| `SUPERVISORY_AUTHORITY_EMAIL` | Email address of the supervisory authority |
| `SUPERVISORY_AUTHORITY_URL` | Website of the supervisory authority |
| `HOSTING_PROVIDER` | Name of the hosting provider |
| `HOSTING_ADDRESS` | Address of the hosting provider |
| `HOSTING_LOCATION` | Server location (country) |
| `HOSTING_PRIVACY_URL` | Privacy policy of the hosting provider |
| `EMAIL_PROVIDER` | Name of the email service provider |
| `EMAIL_PROVIDER_PRIVACY_URL` | Privacy policy of the email provider |
| `PRIVACY_POLICY_DATE` | Date of the privacy policy (e.g. `März 2026`) |
| `ACCOUNT_DELETION_DATE` | Deadline for data deletion after the campaign |
| `DISTRICTS_JSON` | JSON array with `{"number": N, "name": "..."}` per district |

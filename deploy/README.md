# Deployment runbook

Status: deployment preparation, not approval to launch with real student records. Target: one Linux server with systemd, Node 24 and Caddy. No Docker required. This repository does not provision a host or configure paid services.

## Architecture and limits

Internet HTTPS -> Caddy on 443 -> Node on 127.0.0.1:4182 -> SQLite on a persistent local disk. Run one Node process, one host, and no replicas. Do not place the database on network storage or ephemeral hosting. Code is read-only to the service; data lives outside releases. The original `dist` prototype is not the production application.

The proxy overwrites `X-Forwarded-Proto` and `X-Sprout-Client-IP`. Node accepts those headers only in explicit loopback-proxy mode, from loopback. The origin and Host must match the configured HTTPS domain. Do not expose port 4182, run untrusted processes on the host, or add another proxy/CDN without reviewing the trust boundary. Rate limits are process-local and reset on restart.

## Prepare the host

Install a maintained Node 24 release at `/usr/bin/node`, Caddy from its official distribution, and systemd. Choose the server region after deciding where the business and schools will operate. Point the application domain's DNS to the server. Allow inbound 80/443 and restrict SSH to operators. Keep 4182 private.

Create a dedicated system account and directories (as root):

```sh
useradd --system --home-dir /var/lib/tivlumi --shell /usr/sbin/nologin tivlumi
install -d -o root -g root -m 0755 /opt/tivlumi/releases
install -d -o tivlumi -g tivlumi -m 0700 /var/lib/tivlumi
install -d -o root -g tivlumi -m 0750 /etc/tivlumi
```

Export a reviewed Git commit into `/opt/tivlumi/releases/COMMIT`, then point `/opt/tivlumi/current` at that release. Keep releases owned by root and readable by the service. Do not copy your local databases, keys, logs or completed trial scorecards. There is no dependency install/build step for the runtime: include `server/` and `dist/assets/`, since the server uses shared PDF, style and exercise assets.

## Secrets and first startup

Copy `deploy/production.env.example` to `/etc/tivlumi/production.env` and set the real HTTPS origin and owner email. Keep it root-owned, mode 0600 (systemd reads it). Generate the MFA key once, outside the checkout:

```sh
umask 077
node -e "require('node:fs').writeFileSync('/etc/tivlumi/mfa.key',require('node:crypto').randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})"
chown root:tivlumi /etc/tivlumi/mfa.key
chmod 0640 /etc/tivlumi/mfa.key
```

Create `/etc/tivlumi/bootstrap-password` using a secure editor with a unique 16–256 character password. Set owner root, group tivlumi and mode 0640. Never place credentials on a command line, in Git, or in screenshots. Store a protected copy of the MFA key separately from the database backups; losing it prevents existing privileged MFA sign-in.

Copy `deploy/tivlumi.service` to `/etc/systemd/system/tivlumi.service`. Verify `/usr/bin/node --version` is 24.x. Set the same real domain in `deploy/Caddyfile` and install it as the Caddy configuration. Caddy needs DNS and network access to obtain the certificate.

```sh
systemd-analyze verify /etc/systemd/system/tivlumi.service
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl daemon-reload
systemctl enable --now tivlumi
systemctl reload caddy
```

Check `systemctl status tivlumi` and `journalctl -u tivlumi`. Test `https://YOUR-DOMAIN/api/health`, which checks the database connection, and open the application. Sign in as owner, enroll an authenticator and save recovery codes. Create the first school and enroll its admin in MFA. Delete the bootstrap-password file and remove the two SPROUT_OWNER settings after initialization; restart and verify sign-in again. Never regenerate the MFA key on restart.

The existing direct-TLS mode remains available for local rehearsals; see `server/README.md`. Loopback-proxy mode requires no Node TLS certificate files. Test inbox is forbidden with a public origin.

## Backups, upgrades and rollback

Before any upgrade, take and verify an encrypted portable backup using `server/portable-recovery.cjs`. That CLI receives a base64-encoded passphrase on standard input, never an argument. A Linux example using an existing restricted passphrase file:

```sh
set -o pipefail
export SPROUT_DATABASE=/var/lib/tivlumi/school.sqlite
base64 -w0 /etc/tivlumi/backup-passphrase | node server/portable-recovery.cjs Backup '' --production /var/backups/tivlumi
```

Create the passphrase file with no trailing newline and at least 16 characters; restrict it and the backup destination to authorized operators. Run from the release directory. This captures a consistent online SQLite copy, excluding sessions, access links and test inbox records. Verify the returned archive with the same CLI, replacing `Backup ''` with `Verify /ABSOLUTE/ARCHIVE.sproutpack`. Restore uses `Restore /ABSOLUTE/ARCHIVE.sproutpack` and outputs a separate database, never overwriting the live one. The portable format currently limits databases to 256 MiB.

Before launch, configure an unattended backup timer, copy encrypted archives off the host, enforce retention, and alert on failed/overdue backups. The existing Windows scheduler is for local rehearsals; it is not a Linux backup service. Test recovery on another host with the separately stored MFA key.

Deploy upgrades into a new release directory, stop the service, change the `current` symlink, and start it. The service drains requests on SIGTERM before closing SQLite. Preserve the previous release. For rollback, stop the service and restore a compatible database backup to a separate path as well as the prior code; do not assume schema changes are reversible. Document the recovery-point loss before switching databases.

## Release checks and remaining launch decisions

GitHub validation runs API, direct-TLS/MFA and proxy deployment tests on Linux. Run them locally before releasing as well. These checks do not provision a server or verify its firewall, certificate renewal, systemd isolation or off-host recovery.

Before allowing real schools:

- Choose domain, provider, region, operating country and privacy/retention policies.
- Configure and test real email delivery. Current production invitations/recovery use manually shared links; the private test inbox does not send email.
- Choose billing integration and subscription policies; current entitlements are managed by the platform owner, not a payment provider.
- Configure external uptime/error and backup monitoring, retention, and an incident contact.
- Complete an independent security review, two-school access-isolation trial and real-device usability trial; verify owner/admin MFA and a parent's saved PDF after restoration.
- Validate load and database capacity for the first cohort. This deployment is a single-host pilot architecture, not high availability.

References: https://caddyserver.com/docs/automatic-https and https://caddyserver.com/docs/caddyfile/directives/reverse_proxy

### Local document-import dependency

Before enabling PDF/Word imports on a fresh server, install Python 3 and venv support. Create a virtual environment at `/opt/tivlumi/import-venv`, install `server/requirements-import.txt` into it, and set `TIVLUMI_PYTHON=/opt/tivlumi/import-venv/bin/python` in the service environment. Keep the interpreter and packages readable/executable by the service user. Documents are processed locally; no conversion provider or outbound service is required. Node-only features continue working if the importer dependency is unavailable.

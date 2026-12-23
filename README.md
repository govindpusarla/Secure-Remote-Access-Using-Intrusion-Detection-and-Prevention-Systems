# SecureNet – Secure Remote Access Using IDS/IPS

**Problem Statement:** PS-CYBER-07 – Secure Remote Access Using Intrusion Detection and Prevention Systems

SecureNet is a full-stack prototype for secure remote access to institutional lab resources. It verifies user identity, enforces role-based permissions, monitors network traffic through **Suricata**, turns suspicious activity into security alerts, blocks malicious sources (including **Suricata inline IPS / NFQUEUE** drop rules), and gives administrators one centralized dashboard for logins, alerts, blocked IPs, incidents and reports.

| Layer | Technology |
|---|---|
| Frontend | Built static HTML/CSS/JS bundle served by Flask: React 18 + TypeScript + Vite + Tailwind CSS, Recharts, Three.js (`frontend/`) |
| Backend | Python 3.13 + Flask 3.1 + Flask-SQLAlchemy + Flask-CORS |
| Database | SQLite by default (zero setup) or **MySQL** via `DATABASE_URL` (`PyMySQL`) |
| IDS/IPS | Suricata EVE JSON alert ingestion (HTTP API or file-tail parser) + inline NFQUEUE drop rules, risk scoring, automatic IP blocking |

> The frontend is already built into `frontend/dist/` and is served by the Flask app at `http://127.0.0.1:5000`. Rebuild it with `npm run build` after changing anything in `frontend/src/`.
>
> The project root also contains an older, independent server-rendered prototype (`app.py`, `templates/`, `static/`, `tests/test_app.py`). It is not used by the main application; always start SecureNet with `backend/run.py`.

---

## 1. How the Presentation Maps to the Code

| Presentation point | Implemented as |
|---|---|
| Verifies the user's identity through authentication | `backend/app/blueprints/auth.py` – register, login, logout, bearer-token sessions, strong-password policy, change password, session history/expiry/revocation |
| Checks permissions and allows only authorized resources | `backend/app/blueprints/resources.py` + `decorators.py` – roles `student < faculty < admin`, each lab resource has a `required_role`; allowed and denied attempts are stored in `access_logs` and the audit trail |
| Integrates Suricata to monitor traffic and detect suspicious activity | `POST /api/v1/ids/ingest` (API key protected), `backend/scripts/collect_alerts.py` (tails `eve.json`), rules in `backend/ids/local.rules`, plus a built-in **safe attack simulator** using TEST-NET IPs |
| Generates security alerts | Every ingested event is scored by `services/risk_engine.py` (severity, 0–100 risk score, matched keywords) and stored as an `ids_alert` with status workflow `new → acknowledged → resolved` |
| IPS inline prevention blocks matching malicious traffic | `FIREWALL_MODE=inline` + `backend/ids/inline.rules` (`drop` rules) + `backend/scripts/setup_inline_ips.sh` (iptables NFQUEUE → `suricata -q 0`). Also supports `simulation` and `iptables` per-IP blocking, automatic blocking of high-risk alerts and brute-force logins, manual block/unblock, and an IP allowlist |
| Centralized administrator dashboard | `/dashboard`, `/alerts`, `/engine`, `/reports`, `/network-map`, `/users`, `/blocked-ips`, `/audit-logs` pages backed by `/api/v1/dashboard/stats`, `/api/v1/alerts`, `/api/v1/blocked-ips`, `/api/v1/reports/*`, `/api/v1/audit-logs` |
| Global search engine | `/search` page and `Ctrl+K` header search backed by `GET /api/v1/search?q=...` – searches alerts, users, resources, blocked IPs, login attempts, access logs, audit events and access requests with role-scoped results |
| MySQL database | SQLAlchemy models in `backend/app/models.py`; SQLite by default, MySQL through `DATABASE_URL` (bootstrap SQL in `backend/scripts/init_mysql.sql`) |
| Protect institutional resources / identify suspicious activity / affordable single platform | Role-protected lab resource cards, login-attempt monitoring, brute-force auto-block, alert triage, CSV security reports, audit logs |
| MFA and device inventory | Optional authenticator TOTP, single-use hashed recovery codes, encrypted MFA secrets, browser-device inventory, trust/revoke controls |
| Incident response and sessions | Admin incident assignment/notes/evidence/status and session inventory/revocation; expired tokens are rejected and expiry events are audited |
| Live alerts, backups and exports | The **Alerts & Notifications** page (`/notifications`) is available to every signed-in role with role-scoped records; admins also get the IDS Threat Detection queue (`/alerts`). Authenticated SSE pushes new events, with SQLite/MySQL backup endpoints and PDF/CSV reports. |
| VPN visibility | Optional read-only WireGuard peer status via `WIREGUARD_INTERFACE`; SecureNet does not configure VPNs or firewall rules |

### Additional security controls and operational boundaries

- MFA is optional per user and uses an authenticator app. Keep `SECRET_KEY` stable because it encrypts MFA secrets; recovery codes are shown once and only their password hashes are stored.
- Browser device IDs are random persistent identifiers, hashed in the database. They provide inventory and revocation—not cryptographic device attestation.
- Backups are administrator-only and stored in `BACKUP_DIR` (default `backend/backups/`, excluded from version control). SQLite restore checks the database integrity and required tables. MySQL backup/restore requires `mysqldump`/`mysql` on the server host.
- Incident investigation is attached to real IDS alert records. Live browser updates use SSE; notifications and alerts remain stored in the database.
- WireGuard status is read-only and requires an independently configured interface plus the `wg` utility. It does not create user tunnels or grant network access. Suricata and its EVE log/parser are also separately configured; the bundled simulator is only for controlled demonstrations.
- For deployment beyond localhost, use HTTPS, a strong persistent `SECRET_KEY` and IDS key, restrictive `CORS_ORIGINS`, private backup storage, and explicit administrator-controlled firewall configuration.

---

## 2. Architecture

```text
Remote user / attacker VM
          |
          | HTTPS (Nginx TLS reverse proxy in a real lab, or direct local demo)
          v
+--------------------------------------------+
| SecureNet Flask app (backend/run.py)       |
|  - serves built frontend from frontend/dist|
|  - auth + sessions + RBAC                  |
|  - protected lab resources + access logs   |
|  - blocked-IP middleware (app-level IPS)   |
|  - dashboard, alerts, reports, audit APIs  |
|  - role-aware global search API            |<-----------+
+---------------------+----------------------+            |
                      |                                   |
                      v                                   |
        +--------------------------+         +------------+-------------+
        | SQLite (default) / MySQL |         | Prevention service       |
        | users, sessions, logs,   |         | simulation | iptables |  |
        | alerts, blocked IPs      |         | inline (Suricata NFQUEUE)|
        +-------------+------------+         +--------------------------+
                      ^
                      | alerts (HTTP ingest or parser daemon)
        +-------------+------------+
        | Suricata IDS/IPS         |
        | eve.json alerts          |
        | inline.rules -> NFQUEUE  |
        +--------------------------+
```

### Risk scoring for Suricata alerts

| Condition | Severity | Risk score | Automatic action |
|---|---|---|---|
| High-risk keyword (SQL injection, nmap, port scan, brute force, exploit, etc.) | high | 90 | Block source IP if auto-block is enabled |
| Unknown signature with Suricata severity 1 | high | 85 | Block source IP |
| Unknown signature with Suricata severity 2 | medium | 55 | Alert only |
| Suricata severity 3 | low | 25 | Alert only |
| Source IP is allowlisted | unchanged | unchanged | Alert only (`alert_only_allowlisted`) |

Brute-force login detection: after `LOGIN_MAX_ATTEMPTS` failed logins from one IP within `LOGIN_WINDOW_MINUTES`, a high-severity alert is created and the IP is blocked for `AUTO_BLOCK_MINUTES` (unless allowlisted).

---

## 3. Project Structure

```text
GVP/
├── README.md
├── pytest.ini                       # pytest defaults to backend/tests
├── .venv/                           # local virtual environment (not committed)
├── app.py, templates/, static/      # legacy standalone prototype (not used by SecureNet)
├── backend/
│   ├── run.py                       # python run.py  -> serves API + built frontend on :5000
│   ├── requirements.txt
│   ├── .env / .env.example
│   ├── API_REFERENCE.md
│   ├── app/
│   │   ├── __init__.py              # app factory, SPA serving, health, IP-block middleware
│   │   ├── config.py
│   │   ├── models.py                # users, sessions, login attempts, resources, access logs, alerts, blocked IPs, audit logs
│   │   ├── decorators.py            # bearer auth + RBAC decorators
│   │   ├── cli.py                   # init-db, seed
│   │   ├── blueprints/              # auth/MFA, devices, sessions, backups, incidents, resources, IDS, reports, etc.
│   │   └── services/                # MFA, prevention, risk_engine, Suricata, login guard, sessions, audit, analytics
│   ├── ids/
│   │   ├── local.rules              # Suricata IDS alert rules
│   │   ├── inline.rules             # Suricata inline IPS drop rules
│   │   ├── suricata.yaml.example    # EVE + inline checklist
│   │   └── sample_alerts.jsonl      # demo EVE events
│   ├── scripts/
│   │   ├── collect_alerts.py        # tail eve.json / --once ingestion
│   │   ├── seed_demo_telemetry.py   # realistic demo alerts/logins/access for UI screenshots & viva
│   │   ├── setup_inline_ips.sh      # Linux: NFQUEUE + Suricata inline IPS setup/teardown
│   │   └── init_mysql.sql           # MySQL database + user bootstrap
│   └── tests/                       # automated backend suite
└── frontend/
    ├── src/                         # React pages, components, 3D scenes, API client
    ├── dist/                        # production build served by Flask (prebuilt)
    └── package.json
```

---

## 4. Quick Start (Windows PowerShell)

Run from the project root (`GVP`):

```powershell
# 1. Python dependencies (virtual environment already exists on this machine)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# 2. Configuration
Copy-Item backend\.env.example backend\.env
notepad backend\.env      # set SECRET_KEY, IDS_API_KEY and (optionally) DATABASE_URL

# 3. Create tables + demo accounts/resources
cd backend
..\.venv\Scripts\python.exe -m flask --app run.py seed

# 4. (Optional) Populate 7 realistic alerts + recent logins/access for a rich dashboard
..\.venv\Scripts\python.exe scripts\seed_demo_telemetry.py

# 5. Start the full app (API + built frontend)
..\.venv\Scripts\python.exe run.py
```

Open **http://127.0.0.1:5000** in a browser. The built frontend in `frontend/dist/` is served automatically; API calls go to `/api/v1/*`.

On Linux/macOS use `.venv/bin/python` instead of `..\.venv\Scripts\python.exe`.

### Frontend development / rebuild

```powershell
cd frontend
npm install
npm run build        # updates frontend/dist, served by Flask on next page load
# or: npm run dev    # Vite dev server on http://localhost:5173, proxies /api to :5000
```

### Demo accounts (created by `seed`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@securenet.local` | `Admin@12345` |
| Faculty | `faculty@securenet.local` | `Faculty@12345` |
| Student | `student@securenet.local` | `Student@12345` |

Change these in `backend/.env` **before** seeding for the first time. Re-running `seed` is safe and does not reset passwords of existing accounts. Self-registration only allows `student` or `faculty`; admins are created by an existing admin or by `seed`.

### Quick demo tour for judges

1. Log in as **admin** → **Overview** shows live totals, alert severity chart, login summary, recent alerts, active sessions and system status (`IPS: INLINE` after switching mode).
2. **Real-time Monitor** (`/engine`) → click a scenario in **Live IDS/IPS Threat Simulator** (e.g. *SQL Injection Attack*). A real alert is created, risk-scored and the TEST-NET source IP is auto-blocked; the **Blocked IPs** page and dashboard update within seconds. Use **Risk Engine Dry-Run Tester** to show scoring without writing to the DB.
3. **Threat Detection** (`/alerts`) → filter by severity/status, acknowledge/resolve, manually block a source IP.
4. **Global Search** (`/search` or `Ctrl+K` in the header) → search `SQL Injection`, `203.0.113`, `admin`, `failed` or `Lab` to jump across alerts, users, blocked IPs, login attempts, access logs, audit events and access requests in one place.
5. **Security Analytics** (`/reports`) → summary for 1–90 days and CSV exports (alerts, logins, access, audit, blocked IPs).
6. Log out and log in as **student** → only *Computer Lab A* is visible; launching *Cyber Security Lab* (by direct API call or URL) is denied with HTTP 403 and logged as denied access.
7. In **Settings**, enable authenticator MFA by scanning the setup URI, confirm a code, and store the one-time recovery codes securely. Use **Incidents** to assign/update an alert; **Backups** to create and download an administrator backup.
8. Trigger repeated wrong passwords from a controlled test IP (or use the simulator) to demonstrate brute-force alert + temporary block.

---

## 5. Suricata IDS Integration

### Step A – Configure Suricata

1. Add the rules in `backend/ids/local.rules` (IDS alert mode) to Suricata's `local.rules`.
2. Ensure `eve.json` logging is enabled. See `backend/ids/suricata.yaml.example` for the relevant settings.
3. Restart Suricata and confirm alerts are written to `/var/log/suricata/eve.json`.

### Step B – Send alerts to SecureNet

**Option 1: Parser daemon (recommended for a Linux lab)**

```bash
cd backend
SURICATA_EVE_PATH=/var/log/suricata/eve.json \
  python scripts/collect_alerts.py --interval 2
```

The parser keeps a byte offset in `.suricata_parser_state.json`, reads only new complete lines, ingests `event_type == "alert"` events and ignores other EVE events. Useful flags: `--help`, `--once`, `--from-start`, `--reset-state`, `--file`.

**Option 2: HTTP push**

Set a strong `IDS_API_KEY` in `backend/.env`, then send each Suricata alert object:

```http
POST /api/v1/ids/ingest
X-IDS-API-Key: <your key>
Content-Type: application/json

{ "timestamp": "...", "event_type": "alert", "src_ip": "...", "dest_ip": "...", "alert": { ... } }
```

If `IDS_API_KEY` is empty, ingestion is disabled with HTTP 503. Duplicate `event_uuid` values are ignored.

### Step C – Try the bundled sample on Windows

```powershell
cd backend
..\.venv\Scripts\python.exe scripts\collect_alerts.py `
  --file ids\sample_alerts.jsonl --from-start --once `
  --state-file "$env:TEMP\securenet_demo_state.json"
```

Expected log: `processed: 4, stored: 3, duplicates: 0, ignored: 1, errors: 0`.

---

## 6. Intrusion Prevention Modes (including Inline IPS)

Set `FIREWALL_MODE` in `backend/.env`:

| Mode | Behaviour |
|---|---|
| `simulation` (default) | Blocks are stored in the DB and enforced by the Flask middleware; firewall actions are logged only. Safe on Windows/macOS/Linux. |
| `iptables` | Linux lab only. Adds/removes `iptables -I INPUT -s <ip> -j DROP` using argument lists (no shell). Requires root/CAP_NET_ADMIN. |
| `inline` | **Suricata inline IPS.** Suricata runs in NFQUEUE mode (`suricata -q 0`) and drops malicious packets itself using the `drop` rules in `backend/ids/inline.rules`. SecureNet still records the alert, auto-blocks high-risk source IPs and rejects them in the application middleware. |

In **all** modes, the Flask app rejects API requests from blocked IPs with HTTP 403 (`ip_blocked`) and records blocked login attempts. Expired blocks are removed automatically; an admin can unblock via `POST /api/v1/blocked-ips/<id>/unblock`.

### Setting up inline IPS on a Linux lab gateway

```bash
# 1. Copy the drop rules and start Suricata in NFQUEUE mode (as root)
cd backend
sudo ./scripts/setup_inline_ips.sh --queue 0
# optional: also queue traffic addressed to the gateway itself
# sudo ./scripts/setup_inline_ips.sh --queue 0 --include-local

# 2. Set in backend/.env
#    FIREWALL_MODE=inline
#    IPS_INLINE_QUEUE=0
#    then restart the SecureNet backend.

# 3. Stream Suricata alerts into SecureNet
python scripts/collect_alerts.py --interval 2

# Teardown (stops Suricata, removes NFQUEUE rules)
sudo ./scripts/setup_inline_ips.sh --teardown --queue 0
```

The script enables IPv4 forwarding, installs `iptables -I FORWARD -j NFQUEUE --queue-num 0`, copies `ids/inline.rules` into Suricata's rules directory, validates the config (`suricata -T`) and starts `suricata -D -q 0`. Use `ids/inline.rules` **instead of** `local.rules` when Suricata runs inline (same SIDs; duplicates would be rejected).

**Allowlist:** `IP_ALLOWLIST` defaults to `127.0.0.1,::1` so the local admin is not locked out. Allowlisted IPs are never auto-blocked or manually blocked. For a real lab, set this to the admin workstation/VPN IP or subnet. When running behind Nginx, set `TRUST_PROXY=true` and pass the real client IP (`X-Forwarded-For`); do not expose the Flask port directly.

---

## 7. Using MySQL Instead of SQLite

```powershell
mysql -u root -p < backend\scripts\init_mysql.sql
```

The script creates the `securenet` database and the `securenet` user (change the password in the script before running). Then in `backend/.env`:

```env
DATABASE_URL=mysql+pymysql://securenet:ChangeThisStrongPassword!@localhost:3306/securenet?charset=utf8mb4
```

Then create tables and demo data:

```powershell
cd backend
..\.venv\Scripts\python.exe -m flask --app run.py seed
..\.venv\Scripts\python.exe run.py
```

`PyMySQL` is in `backend/requirements.txt`; leave `DATABASE_URL=` empty to keep using the zero-setup SQLite file `backend/securenet.db`.

---

## 8. Running the Tests

From `backend/`:

```powershell
..\.venv\Scripts\python.exe -m pytest -q
```

Coverage includes:

- Registration, login, logout, token invalidation, password change
- Admin user CRUD, suspend, role change, password reset
- RBAC denials and audit logging
- Resource access allowed/denied with access logs
- Brute-force detection, auto-block, blocked middleware, unblock
- Allowlisted IP handling
- Suricata API authentication, validation, duplicate handling
- High/medium/low risk scoring and prevention actions
- Inline IPS mode (no shell calls, drop rules exposed, app-level block still enforced)
- Simulation pipeline (`/ids/simulate`), risk preview (`/ids/assess`), engine metadata
- EVE parser file offset and sample ingestion
- Dashboard statistics, filters, permission checks
- Report summary and all five CSV export types
- MFA enrollment, encrypted TOTP secrets, recovery-code use, and challenge binding
- Device trust/revocation, admin session revocation and expiry audit events
- Incident assignment, investigation notes/evidence, and role enforcement
- SQLite backup integrity, download and restore; PDF export and read-only VPN status
- SSE delivery of newly ingested alerts

The legacy prototype has its own tests: `.\.venv\Scripts\python.exe -m pytest tests -q` (4 passed).

---

## 9. Configuration Reference (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `SECRET_KEY` | dev value | Flask signing key; change in `.env` |
| `DATABASE_URL` | SQLite `backend/securenet.db` | Blank = SQLite; or MySQL URL |
| `HOST` / `PORT` | `127.0.0.1` / `5000` | Bind address |
| `FLASK_DEBUG` | `false` | Never `true` in production |
| `SESSION_HOURS` | `8` | Bearer-token lifetime |
| `LOGIN_MAX_ATTEMPTS` | `5` | Failures before alert/block |
| `LOGIN_WINDOW_MINUTES` | `5` | Failure counting window |
| `AUTO_BLOCK_ENABLED` | `true` | Enable auto-block on brute force |
| `AUTO_BLOCK_MINUTES` | `15` | Brute-force block duration |
| `IDS_API_KEY` | empty | Required for `/api/v1/ids/ingest` |
| `AUTO_BLOCK_ON_IDS` | `true` | Auto-block high-severity Suricata alerts |
| `IDS_AUTO_BLOCK_MINUTES` | `30` | IDS-triggered block duration |
| `SURICATA_EVE_PATH` | `/var/log/suricata/eve.json` | Default file for parser |
| `IP_ALLOWLIST` | `127.0.0.1,::1` | IPs/CIDRs that are never blocked |
| `FIREWALL_MODE` | `simulation` | `simulation`, `iptables` or `inline` |
| `IPS_INLINE_QUEUE` | `0` | NFQUEUE number for `inline` mode |
| `TRUST_PROXY` | `false` | Enable when behind trusted Nginx |
| `CORS_ORIGINS` | `*` | Comma-separated frontend origins |
| `AUTO_CREATE_DB` | `true` | Create tables at startup |
| `WIREGUARD_INTERFACE` | empty | Optional, read-only status interface name (e.g. `wg0`) |
| `BACKUP_DIR` | `backend/backups` | Private directory for database snapshots |

Full endpoint documentation: [`backend/API_REFERENCE.md`](backend/API_REFERENCE.md).

---

## 10. Security Notes and Limitations

- This is an academic prototype, not a hardened production gateway. For real deployment use TLS termination at Nginx, strong unique secrets, least-privilege firewall permissions, database backups, and log retention policies.
- Only run Suricata/attack tests on systems you own or have written authorization to test. The built-in simulator only uses reserved TEST-NET/documentation IP ranges.
- `IDS_API_KEY` must be changed from the example value before enabling HTTP ingestion.
- `IP_ALLOWLIST` protects the local admin; do not expose the app to the internet without changing it and configuring a reverse proxy.
- Prevention is enforced inside the Flask app in every mode. `iptables` and `inline` require Linux; the test suite runs with `simulation`/`inline` config without touching a real firewall.
- Suricata must run separately (VM, gateway or Linux host); this project provides the ingestion, parser, storage, dashboard, response workflow and inline-mode setup helper.
- The API intentionally returns generic login errors and does not expose password hashes.
- Possible future extensions: TOTP MFA, WebSocket push for the dashboard, Docker Compose for MySQL + Suricata, Alembic migrations.

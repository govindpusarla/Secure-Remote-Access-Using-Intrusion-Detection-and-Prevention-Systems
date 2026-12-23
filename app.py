import hmac
import os
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from functools import wraps
from pathlib import Path

import click
from flask import Flask, abort, current_app, flash, g, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash


ATTEMPT_WINDOW_MINUTES = 10
BLOCK_MINUTES = 15
FAILED_ATTEMPT_THRESHOLD = 5


def utc_now():
    return datetime.now(timezone.utc)


def make_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_mapping(
        SECRET_KEY=os.environ.get("SECURENET_SECRET_KEY") or secrets.token_hex(32),
        DATABASE=os.environ.get(
            "SECURENET_DATABASE", str(Path(app.instance_path) / "securenet.sqlite3")
        ),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("SECURENET_HTTPS", "").lower() == "true",
    )
    if test_config:
        app.config.update(test_config)

    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    initialize_database(app)
    app.teardown_appcontext(close_db)

    @app.before_request
    def protect_post_requests():
        if request.method == "POST":
            supplied_token = request.form.get("csrf_token", "")
            expected_token = session.get("csrf_token", "")
            if not expected_token or not hmac.compare_digest(supplied_token, expected_token):
                abort(400, description="The form expired or was invalid. Please try again.")

    @app.context_processor
    def inject_template_values():
        if "csrf_token" not in session:
            session["csrf_token"] = secrets.token_urlsafe(32)
        return {"csrf_token": session["csrf_token"]}

    @app.before_request
    def load_user():
        user_id = session.get("user_id")
        g.user = get_db().execute(
            "SELECT id, username, role FROM users WHERE id = ?", (user_id,)
        ).fetchone() if user_id else None

    @app.get("/")
    def index():
        return redirect(url_for("dashboard") if g.user else url_for("login"))

    @app.route("/login", methods=("GET", "POST"))
    def login():
        if g.user:
            return redirect(url_for("dashboard"))
        if request.method == "POST":
            username = request.form.get("username", "").strip()
            password = request.form.get("password", "")
            now = utc_now()
            db = get_db()
            blocked = db.execute(
                "SELECT blocked_until FROM blocked_ips WHERE ip_address = ?", (client_ip(),)
            ).fetchone()
            if blocked and parse_datetime(blocked["blocked_until"]) > now:
                record_activity(
                    None, username, "blocked", "Login denied while this address is blocked."
                )
                flash("Access is temporarily blocked. Contact an administrator if you need help.", "error")
                return render_template("login.html"), 429

            user = db.execute(
                "SELECT id, username, password_hash, role FROM users WHERE username = ?",
                (username,),
            ).fetchone()
            if user and check_password_hash(user["password_hash"], password):
                session.clear()
                session["user_id"] = user["id"]
                session["csrf_token"] = secrets.token_urlsafe(32)
                record_activity(user["id"], username, "success", "Successful sign-in.")
                return redirect(url_for("dashboard"))

            record_activity(None, username, "failed", "Invalid username or password.")
            cutoff = (now - timedelta(minutes=ATTEMPT_WINDOW_MINUTES)).isoformat()
            failures = db.execute(
                """SELECT COUNT(*) FROM activity_logs
                   WHERE ip_address = ? AND outcome = 'failed' AND created_at >= ?""",
                (client_ip(), cutoff),
            ).fetchone()[0]
            if failures >= FAILED_ATTEMPT_THRESHOLD:
                block_until = (now + timedelta(minutes=BLOCK_MINUTES)).isoformat()
                db.execute(
                    """INSERT INTO blocked_ips (ip_address, blocked_until)
                       VALUES (?, ?) ON CONFLICT(ip_address)
                       DO UPDATE SET blocked_until = excluded.blocked_until""",
                    (client_ip(), block_until),
                )
                create_alert(
                    "high",
                    "Repeated failed sign-ins",
                    "An address exceeded the failed sign-in threshold and was temporarily blocked.",
                    client_ip(),
                )
                db.commit()
                flash("Too many failed attempts. This address is blocked for 15 minutes.", "error")
                return render_template("login.html"), 429
            db.commit()
            flash("Sign-in failed. Check your details and try again.", "error")
        return render_template("login.html")

    @app.route("/register", methods=("GET", "POST"))
    def register():
        if g.user:
            return redirect(url_for("dashboard"))
        if request.method == "POST":
            username = request.form.get("username", "").strip()
            password = request.form.get("password", "")
            if len(username) < 3 or len(username) > 40:
                flash("Username must be between 3 and 40 characters.", "error")
            elif len(password) < 10:
                flash("Use a password with at least 10 characters.", "error")
            else:
                try:
                    db = get_db()
                    cursor = db.execute(
                        "INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'student')",
                        (username, generate_password_hash(password)),
                    )
                    db.commit()
                    session.clear()
                    session["user_id"] = cursor.lastrowid
                    session["csrf_token"] = secrets.token_urlsafe(32)
                    record_activity(cursor.lastrowid, username, "success", "Account registered.")
                    return redirect(url_for("dashboard"))
                except sqlite3.IntegrityError:
                    flash("That username is already in use.", "error")
        return render_template("register.html")

    @app.post("/logout")
    def logout():
        if g.user:
            record_activity(g.user["id"], g.user["username"], "success", "Signed out.")
        session.clear()
        return redirect(url_for("login"))

    @app.get("/dashboard")
    @login_required
    def dashboard():
        db = get_db()
        recent_activity = db.execute(
            """SELECT username, outcome, details, created_at FROM activity_logs
               WHERE user_id = ? ORDER BY id DESC LIMIT 8""",
            (g.user["id"],),
        ).fetchall()
        return render_template("dashboard.html", recent_activity=recent_activity)

    @app.get("/admin")
    @login_required
    @admin_required
    def admin():
        db = get_db()
        counts = {
            "users": db.execute("SELECT COUNT(*) FROM users").fetchone()[0],
            "allowed": db.execute(
                "SELECT COUNT(*) FROM activity_logs WHERE outcome = 'success'"
            ).fetchone()[0],
            "denied": db.execute(
                "SELECT COUNT(*) FROM activity_logs WHERE outcome IN ('failed', 'blocked')"
            ).fetchone()[0],
            "alerts": db.execute(
                "SELECT COUNT(*) FROM alerts WHERE status = 'open'"
            ).fetchone()[0],
        }
        activity = db.execute(
            "SELECT * FROM activity_logs ORDER BY id DESC LIMIT 30"
        ).fetchall()
        alerts = db.execute(
            "SELECT * FROM alerts ORDER BY id DESC LIMIT 20"
        ).fetchall()
        return render_template("admin.html", counts=counts, activity=activity, alerts=alerts)

    @app.post("/admin/alerts/<int:alert_id>/resolve")
    @login_required
    @admin_required
    def resolve_alert(alert_id):
        db = get_db()
        db.execute(
            "UPDATE alerts SET status = 'resolved' WHERE id = ?", (alert_id,)
        )
        db.commit()
        flash("Alert marked as resolved.", "success")
        return redirect(url_for("admin"))

    @app.cli.command("create-admin")
    @click.option("--username", prompt=True)
    @click.password_option()
    def create_admin(username, password):
        """Create an administrator account."""
        if len(password) < 10:
            raise click.ClickException("Password must contain at least 10 characters.")
        try:
            get_db().execute(
                "INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'admin')",
                (username.strip(), generate_password_hash(password)),
            )
            get_db().commit()
        except sqlite3.IntegrityError as error:
            raise click.ClickException("That username is already in use.") from error
        click.echo("Administrator account created.")

    @app.cli.command("init-db")
    def init_db_command():
        """Initialize the application database."""
        initialize_database(app)
        click.echo("Database initialized.")

    return app


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not g.user:
            return redirect(url_for("login"))
        return view(*args, **kwargs)
    return wrapped


def admin_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if g.user["role"] != "admin":
            abort(403)
        return view(*args, **kwargs)
    return wrapped


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(current_app.config["DATABASE"])
        g.db.row_factory = sqlite3.Row
    return g.db


def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def initialize_database(app):
    with closing(sqlite3.connect(app.config["DATABASE"])) as connection:
        db = connection
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'admin')),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER REFERENCES users(id),
                username TEXT NOT NULL,
                ip_address TEXT NOT NULL,
                outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failed', 'blocked')),
                details TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                ip_address TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS blocked_ips (
                ip_address TEXT PRIMARY KEY,
                blocked_until TEXT NOT NULL
            );
            """
        )
        db.commit()


def client_ip():
    return request.remote_addr or "unknown"


def record_activity(user_id, username, outcome, details):
    db = get_db()
    db.execute(
        """INSERT INTO activity_logs
           (user_id, username, ip_address, outcome, details, created_at)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (user_id, username or "unknown", client_ip(), outcome, details, utc_now().isoformat()),
    )
    db.commit()


def create_alert(severity, title, description, ip_address):
    get_db().execute(
        """INSERT INTO alerts
           (severity, title, description, ip_address, created_at)
           VALUES (?, ?, ?, ?, ?)""",
        (severity, title, description, ip_address, utc_now().isoformat()),
    )


def parse_datetime(value):
    parsed = datetime.fromisoformat(value)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


app = make_app()

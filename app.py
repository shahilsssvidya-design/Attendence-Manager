"""Attendance Manager – web prototype aligned with the 2026–27 mini-project synopsis.

Student records are manually maintained; it is NOT connected to an official college system.
"""
import click
import os
import re
import secrets
import sqlite3
from datetime import date, datetime, timedelta
from functools import wraps
from pathlib import Path

from flask import Flask, abort, g, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

BASE = Path(__file__).resolve().parent
DAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")


def create_app(test_config=None):
    app = Flask(__name__, instance_path=str(BASE / "instance"), instance_relative_config=True)
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    secret_path = Path(app.instance_path) / "secret.key"
    if "SECRET_KEY" in os.environ:
        key = os.environ["SECRET_KEY"]
    elif secret_path.exists():
        key = secret_path.read_text().strip()
    else:
        key = secrets.token_hex(32)
        secret_path.write_text(key)
        try:
            secret_path.chmod(0o600)
        except OSError:
            pass
    app.config.update(
        SECRET_KEY=key,
        DATABASE=str(Path(app.instance_path) / "campusconnect.sqlite3"),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE") == "1",
        MAX_CONTENT_LENGTH=1024 * 1024,
    )
    if test_config:
        app.config.update(test_config)

    def db():
        if "db" not in g:
            conn = sqlite3.connect(app.config["DATABASE"])
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys=ON")
            g.db = conn
        return g.db

    @app.teardown_appcontext
    def close_db(error=None):
        conn = g.pop("db", None)
        if conn is not None:
            conn.close()

    def execute(sql, params=()):
        con = db()
        result = con.execute(sql, params)
        con.commit()
        return result

    def rows(sql, params=()):
        return [dict(r) for r in db().execute(sql, params).fetchall()]

    def row(sql, params=()):
        result = db().execute(sql, params).fetchone()
        return dict(result) if result else None

    def init_db():
        schema = (BASE / "schema.sql").read_text()
        db().executescript(schema)
        db().commit()

    with app.app_context():
        init_db()

    def me():
        if "user_id" not in session:
            return None
        return row("SELECT id, name, email, roll_number, branch, semester, role FROM users WHERE id=?", (session["user_id"],))

    @app.context_processor
    def template_context():
        return {"csrf_token": csrf_token, "current_user": me}

    def csrf_token():
        if "csrf" not in session:
            session["csrf"] = secrets.token_urlsafe(32)
        return session["csrf"]

    @app.before_request
    def check_csrf():
        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            if not secrets.compare_digest(session.get("csrf", ""), request.headers.get("X-CSRF-Token", "")):
                abort(400, description="Request verification failed. Refresh the page and retry.")

    @app.after_request
    def extra_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    @app.errorhandler(400)
    @app.errorhandler(401)
    @app.errorhandler(403)
    @app.errorhandler(404)
    @app.errorhandler(413)
    def handle_errors(error):
        if request.path.startswith("/api/") or request.method != "GET":
            return jsonify(error=error.description), error.code
        return render_template("error.html", message=error.description, code=error.code), error.code

    def login_required(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = me()
            if not user:
                abort(401, description="Please sign in again.")
            g.user = user
            return fn(*args, **kwargs)
        return wrapper

    def role_required(role):
        def deco(fn):
            @wraps(fn)
            @login_required
            def wrapper(*args, **kwargs):
                if g.user["role"] != role:
                    abort(403, description="You don't have permission to do that.")
                return fn(*args, **kwargs)
            return wrapper
        return deco

    def payload():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            abort(400, description="A JSON object is required.")
        return data

    def required_string(d, name, maxlen=200, allow_empty=False):
        value = d.get(name, "")
        if not isinstance(value, str):
            abort(400, description=f"{name} must be text.")
        value = value.strip()
        if (not allow_empty and not value) or len(value) > maxlen:
            abort(400, description=f"{name} is missing or too long.")
        return value

    def iso_date(value, name="date", optional=False):
        if optional and not value:
            return None
        try:
            date.fromisoformat(str(value))
            return str(value)
        except (TypeError, ValueError):
            abort(400, description=f"{name} must be YYYY-MM-DD.")

    def iso_datetime(value, name="date and time"):
        try:
            dt = datetime.fromisoformat(str(value))
            if dt.tzinfo is not None:
                raise ValueError("local time expected")
            return dt.strftime("%Y-%m-%dT%H:%M")
        except (TypeError, ValueError):
            abort(400, description=f"{name} must be a valid local date and time.")

    def boolean(value):
        if not isinstance(value, bool):
            abort(400, description="A true/false value is required.")
        return int(value)

    def subject_exists(subject_id):
        try:
            sid = int(subject_id)
        except (TypeError, ValueError):
            abort(400, description="Choose a valid subject.")
        if not row("SELECT id FROM subjects WHERE id=?", (sid,)):
            abort(400, description="Subject not found.")
        return sid

    @app.get("/")
    def home():
        return redirect(url_for("dashboard") if me() else url_for("login"))

    @app.route("/login", methods=["GET", "POST"])
    def login():
        if request.method == "GET":
            return redirect(url_for("dashboard")) if me() else render_template("auth.html", mode="login")
        data = payload()
        email = required_string(data, "email", 254).lower()
        password = required_string(data, "password", 256)
        user = row("SELECT * FROM users WHERE email=?", (email,))
        if not user or not check_password_hash(user["password_hash"], password):
            abort(401, description="Invalid email or password.")
        session.clear()
        session["user_id"] = user["id"]
        session["csrf"] = secrets.token_urlsafe(32)
        return jsonify(ok=True, redirect=url_for("dashboard"))

    @app.route("/register", methods=["GET", "POST"])
    def register():
        if request.method == "GET":
            return redirect(url_for("dashboard")) if me() else render_template("auth.html", mode="register")
        data = payload()
        name = required_string(data, "name", 80)
        email = required_string(data, "email", 254).lower()
        roll = required_string(data, "roll_number", 22)
        pwd = required_string(data, "password", 256)
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            abort(400, description="Enter a valid email address.")
        if not re.fullmatch(r"[0-9A-Za-z-]{5,22}", roll):
            abort(400, description="Enter a valid college roll number.")
        if len(pwd) < 8:
            abort(400, description="Password must be at least 8 characters.")
        try:
            cur = execute("INSERT INTO users (name,email,roll_number,password_hash,role) VALUES (?,?,?,?,?)",
                          (name,email,roll,generate_password_hash(pwd),"student"))
        except sqlite3.IntegrityError:
            abort(400, description="Email or roll number already registered.")
        session.clear()
        session["user_id"] = cur.lastrowid
        session["csrf"] = secrets.token_urlsafe(32)
        return jsonify(ok=True, redirect=url_for("dashboard"))

    @app.post("/logout")
    def logout():
        session.clear()
        return jsonify(ok=True, redirect=url_for("login"))

    @app.get("/dashboard")
    def dashboard():
        user = me()
        if not user:
            return redirect(url_for("login"))
        return render_template("dashboard.html", user=user)

    @app.get("/api/me")
    @login_required
    def get_me():
        return jsonify(g.user)

    @app.patch("/api/me")
    @login_required
    def update_me():
        data = payload()
        name = required_string(data, "name", 80)
        branch = required_string(data, "branch", 80)
        semester = data.get("semester")
        if type(semester) is not int or not 1 <= semester <= 8:
            abort(400, description="Semester must be between 1 and 8.")
        execute("UPDATE users SET name=?,branch=?,semester=? WHERE id=?",
                (name,branch,semester,g.user["id"]))
        return jsonify(ok=True)

    @app.route("/api/subjects", methods=["GET", "POST"])
    @login_required
    def subjects():
        if request.method == "GET":
            return jsonify(rows("SELECT * FROM subjects ORDER BY name"))
        if g.user["role"] != "admin":
            abort(403)
        d = payload()
        name = required_string(d, "name", 90)
        code = required_string(d, "code", 25)
        faculty = required_string(d, "faculty", 80, True)
        try:
            execute("INSERT INTO subjects (name,code,faculty) VALUES (?,?,?)", (name,code,faculty))
        except sqlite3.IntegrityError:
            abort(400, description="That subject code already exists.")
        return jsonify(ok=True), 201

    @app.patch("/api/subjects/<int:item_id>")
    @role_required("admin")
    def edit_subject(item_id):
        if not row("SELECT id FROM subjects WHERE id=?", (item_id,)):
            abort(404)
        d = payload()
        try:
            execute("UPDATE subjects SET name=?,code=?,faculty=? WHERE id=?",
                    (required_string(d,"name",90),required_string(d,"code",25),
                     required_string(d,"faculty",80,True),item_id))
        except sqlite3.IntegrityError:
            abort(400, description="That subject code already exists.")
        return jsonify(ok=True)

    @app.delete("/api/subjects/<int:item_id>")
    @role_required("admin")
    def delete_subject(item_id):
        if not execute("DELETE FROM subjects WHERE id=?", (item_id,)).rowcount:
            abort(404)
        return jsonify(ok=True)

    @app.route("/api/timetable", methods=["GET", "POST"])
    @login_required
    def timetable():
        if request.method == "GET":
            return jsonify(rows("""SELECT t.*,s.name AS subject,s.code FROM timetable t
                                   JOIN subjects s ON s.id=t.subject_id
                                   ORDER BY CASE t.day WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2
                                   WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5
                                   WHEN 'Saturday' THEN 6 ELSE 7 END,t.start_time"""))
        if g.user["role"] != "admin":
            abort(403)
        d = payload()
        day = required_string(d, "day", 20)
        if day not in DAYS:
            abort(400, description="Invalid day.")
        st = required_string(d, "start_time", 5)
        end = required_string(d, "end_time", 5)
        if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", st) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", end) or end <= st:
            abort(400, description="Choose valid start/end times.")
        sid = subject_exists(d.get("subject_id"))
        room = required_string(d, "room", 50, True)
        execute("INSERT INTO timetable (day,start_time,end_time,subject_id,room) VALUES (?,?,?,?,?)",
                (day,st,end,sid,room))
        return jsonify(ok=True), 201

    @app.patch("/api/timetable/<int:item_id>")
    @role_required("admin")
    def edit_timetable(item_id):
        if not row("SELECT id FROM timetable WHERE id=?", (item_id,)):
            abort(404)
        d = payload()
        day = required_string(d,"day",20)
        st = required_string(d,"start_time",5)
        end = required_string(d,"end_time",5)
        if day not in DAYS or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",st) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",end) or end<=st:
            abort(400, description="Choose a valid day and start/end times.")
        execute("UPDATE timetable SET day=?,start_time=?,end_time=?,subject_id=?,room=? WHERE id=?",
                (day,st,end,subject_exists(d.get("subject_id")),required_string(d,"room",50,True),item_id))
        return jsonify(ok=True)

    @app.delete("/api/timetable/<int:item_id>")
    @role_required("admin")
    def delete_timetable(item_id):
        if not execute("DELETE FROM timetable WHERE id=?", (item_id,)).rowcount:
            abort(404)
        return jsonify(ok=True)

    @app.route("/api/assignments", methods=["GET", "POST"])
    @role_required("student")
    def assignments():
        uid = g.user["id"]
        if request.method == "GET":
            return jsonify(rows("""SELECT a.*,s.name AS subject,s.code FROM assignments a
                                  JOIN subjects s ON s.id=a.subject_id
                                  WHERE a.user_id=? ORDER BY a.done,a.due_date""", (uid,)))
        d = payload()
        title = required_string(d, "title", 120)
        description = required_string(d, "description", 1000, True)
        due = iso_date(d.get("due_date"), "due date")
        sid = subject_exists(d.get("subject_id"))
        execute("INSERT INTO assignments (user_id,subject_id,title,description,due_date) VALUES (?,?,?,?,?)",
                (uid,sid,title,description,due))
        return jsonify(ok=True), 201

    @app.route("/api/assignments/<int:item_id>", methods=["PATCH", "DELETE"])
    @role_required("student")
    def assignment_item(item_id):
        own = row("SELECT * FROM assignments WHERE id=? AND user_id=?", (item_id,g.user["id"]))
        if not own:
            abort(404)
        if request.method == "DELETE":
            execute("DELETE FROM assignments WHERE id=? AND user_id=?", (item_id,g.user["id"]))
        else:
            d = payload()
            done = boolean(d.get("done"))
            execute("UPDATE assignments SET done=? WHERE id=? AND user_id=?", (done,item_id,g.user["id"]))
        return jsonify(ok=True)

    @app.route("/api/attendance", methods=["GET", "PUT"])
    @role_required("student")
    def attendance():
        uid = g.user["id"]
        if request.method == "GET":
            return jsonify(rows("""SELECT s.id AS subject_id,s.name AS subject,s.code,
                                  COALESCE(a.attended,0) AS attended,COALESCE(a.total,0) AS total
                                  FROM subjects s LEFT JOIN attendance a
                                  ON s.id=a.subject_id AND a.user_id=? ORDER BY s.name""",(uid,)))
        d = payload()
        sid = subject_exists(d.get("subject_id"))
        attended, total = d.get("attended"),d.get("total")
        if type(attended) is not int or type(total) is not int or not 0 <= attended <= total <= 10000:
            abort(400, description="Attended and total must be valid non-negative counts.")
        execute("""INSERT INTO attendance (user_id,subject_id,attended,total)
                   VALUES (?,?,?,?) ON CONFLICT(user_id,subject_id)
                   DO UPDATE SET attended=excluded.attended,total=excluded.total""", (uid,sid,attended,total))
        return jsonify(ok=True)

    @app.route("/api/tasks", methods=["GET", "POST"])
    @role_required("student")
    def tasks():
        uid = g.user["id"]
        if request.method == "GET":
            return jsonify(rows("SELECT * FROM tasks WHERE user_id=? ORDER BY done,due_date IS NULL,due_date,id DESC",(uid,)))
        d = payload()
        title = required_string(d, "title", 140)
        due = iso_date(d.get("due_date"), "due date", optional=True)
        execute("INSERT INTO tasks (user_id,title,due_date) VALUES (?,?,?)", (uid,title,due))
        return jsonify(ok=True), 201

    @app.route("/api/tasks/<int:item_id>", methods=["PATCH", "DELETE"])
    @role_required("student")
    def task_item(item_id):
        own = row("SELECT id FROM tasks WHERE id=? AND user_id=?", (item_id,g.user["id"]))
        if not own:
            abort(404)
        if request.method == "DELETE":
            execute("DELETE FROM tasks WHERE id=? AND user_id=?", (item_id,g.user["id"]))
        else:
            d = payload()
            execute("UPDATE tasks SET done=? WHERE id=? AND user_id=?", (boolean(d.get("done")),item_id,g.user["id"]))
        return jsonify(ok=True)

    @app.route("/api/announcements", methods=["GET", "POST"])
    @login_required
    def announcements():
        if request.method == "GET":
            return jsonify(rows("SELECT a.*,u.name AS author FROM announcements a JOIN users u ON u.id=a.created_by ORDER BY a.id DESC"))
        if g.user["role"] != "admin":
            abort(403)
        d = payload()
        title = required_string(d,"title",120)
        body = required_string(d,"body",1600)
        priority = required_string(d,"priority",15)
        if priority not in ("normal", "important"):
            abort(400, description="Invalid announcement priority.")
        execute("INSERT INTO announcements (title,body,priority,created_by) VALUES (?,?,?,?)",
                (title,body,priority,g.user["id"]))
        return jsonify(ok=True), 201

    @app.patch("/api/announcements/<int:item_id>")
    @role_required("admin")
    def edit_announcement(item_id):
        if not row("SELECT id FROM announcements WHERE id=?", (item_id,)):
            abort(404)
        d = payload()
        priority = required_string(d,"priority",15)
        if priority not in ("normal","important"):
            abort(400, description="Invalid priority.")
        execute("UPDATE announcements SET title=?,body=?,priority=? WHERE id=?",
                (required_string(d,"title",120),required_string(d,"body",1600),priority,item_id))
        return jsonify(ok=True)

    @app.delete("/api/announcements/<int:item_id>")
    @role_required("admin")
    def delete_announcement(item_id):
        if not execute("DELETE FROM announcements WHERE id=?", (item_id,)).rowcount:
            abort(404)
        return jsonify(ok=True)

    @app.route("/api/events", methods=["GET", "POST"])
    @login_required
    def events():
        if request.method == "GET":
            return jsonify(rows("SELECT * FROM events ORDER BY starts_at"))
        if g.user["role"] != "admin":
            abort(403)
        d = payload()
        title = required_string(d,"title",120)
        details = required_string(d,"description",1200,True)
        location = required_string(d,"location",100)
        starts_at = iso_datetime(d.get("starts_at"),"event start")
        execute("INSERT INTO events (title,description,location,starts_at,created_by) VALUES (?,?,?,?,?)",
                (title,details,location,starts_at,g.user["id"]))
        return jsonify(ok=True), 201

    @app.patch("/api/events/<int:item_id>")
    @role_required("admin")
    def edit_event(item_id):
        if not row("SELECT id FROM events WHERE id=?", (item_id,)):
            abort(404)
        d = payload()
        execute("UPDATE events SET title=?,description=?,location=?,starts_at=? WHERE id=?",
                (required_string(d,"title",120),required_string(d,"description",1200,True),
                 required_string(d,"location",100),iso_datetime(d.get("starts_at")),item_id))
        return jsonify(ok=True)

    @app.delete("/api/events/<int:item_id>")
    @role_required("admin")
    def delete_event(item_id):
        if not execute("DELETE FROM events WHERE id=?", (item_id,)).rowcount:
            abort(404)
        return jsonify(ok=True)

    @app.get("/api/admin/stats")
    @role_required("admin")
    def admin_stats():
        return jsonify({
            "students": row("SELECT COUNT(*) AS n FROM users WHERE role='student'")["n"],
            "subjects": row("SELECT COUNT(*) AS n FROM subjects")["n"],
            "announcements": row("SELECT COUNT(*) AS n FROM announcements")["n"],
            "events": row("SELECT COUNT(*) AS n FROM events")["n"],
        })

    @app.get("/api/admin/students")
    @role_required("admin")
    def admin_students():
        return jsonify(rows("SELECT id,name,roll_number,email,branch,semester FROM users WHERE role='student' ORDER BY name"))

    @app.post("/api/admin/students")
    @role_required("admin")
    def admin_create_student():
        d = payload()
        name = required_string(d, "name", 80)
        email = required_string(d, "email", 254).lower()
        roll = required_string(d, "roll_number", 22)
        branch = required_string(d, "branch", 80)
        semester = d.get("semester")
        password = required_string(d, "password", 256)
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            abort(400, description="Enter a valid email address.")
        if not re.fullmatch(r"[0-9A-Za-z-]{5,22}", roll):
            abort(400, description="Enter a valid roll number.")
        if type(semester) is not int or not 1 <= semester <= 8:
            abort(400, description="Semester must be between 1 and 8.")
        if len(password) < 8:
            abort(400, description="Temporary password must be at least 8 characters.")
        try:
            execute("INSERT INTO users(name,email,roll_number,branch,semester,password_hash,role) VALUES (?,?,?,?,?,?, 'student')",
                    (name,email,roll,branch,semester,generate_password_hash(password)))
        except sqlite3.IntegrityError:
            abort(400, description="Email or roll number already exists.")
        return jsonify(ok=True), 201

    @app.patch("/api/admin/students/<int:item_id>")
    @role_required("admin")
    def admin_update_student(item_id):
        if not row("SELECT id FROM users WHERE id=? AND role='student'", (item_id,)):
            abort(404)
        d = payload()
        name = required_string(d, "name", 80)
        branch = required_string(d, "branch", 80)
        semester = d.get("semester")
        if type(semester) is not int or not 1 <= semester <= 8:
            abort(400, description="Semester must be between 1 and 8.")
        execute("UPDATE users SET name=?,branch=?,semester=? WHERE id=? AND role='student'",
                (name,branch,semester,item_id))
        return jsonify(ok=True)

    @app.delete("/api/admin/students/<int:item_id>")
    @role_required("admin")
    def admin_delete_student(item_id):
        if not execute("DELETE FROM users WHERE id=? AND role='student'", (item_id,)).rowcount:
            abort(404)
        return jsonify(ok=True)

    @app.get("/api/admin/records")
    @role_required("admin")
    def admin_records():
        return jsonify({
            "assignments": rows("""SELECT a.id,a.title,a.description,a.due_date,a.done,
                u.name AS student,u.roll_number,s.name AS subject,s.code
                FROM assignments a JOIN users u ON u.id=a.user_id
                JOIN subjects s ON s.id=a.subject_id ORDER BY a.due_date"""),
            "attendance": rows("""SELECT a.id,a.user_id,a.subject_id,a.attended,a.total,
                u.name AS student,u.roll_number,s.name AS subject,s.code
                FROM attendance a JOIN users u ON u.id=a.user_id
                JOIN subjects s ON s.id=a.subject_id ORDER BY u.name,s.name"""),
            "tasks": rows("""SELECT t.id,t.title,t.due_date,t.done,u.name AS student,u.roll_number
                FROM tasks t JOIN users u ON u.id=t.user_id ORDER BY t.due_date""")
        })

    @app.post("/api/admin/assignments")
    @role_required("admin")
    def admin_create_assignment():
        d = payload()
        title = required_string(d, "title", 120)
        description = required_string(d, "description", 1000, True)
        due = iso_date(d.get("due_date"), "due date")
        sid = subject_exists(d.get("subject_id"))
        target = d.get("student_id")
        if target == "all" or target is None:
            student_ids = [r["id"] for r in rows("SELECT id FROM users WHERE role='student'")]
        else:
            try: target = int(target)
            except (TypeError, ValueError): abort(400, description="Choose a valid student.")
            student_ids = [r["id"] for r in rows("SELECT id FROM users WHERE id=? AND role='student'", (target,))]
        if not student_ids:
            abort(400, description="No matching student accounts found.")
        for uid in student_ids:
            execute("INSERT INTO assignments(user_id,subject_id,title,description,due_date) VALUES (?,?,?,?,?)",
                    (uid,sid,title,description,due))
        return jsonify(ok=True, created=len(student_ids)), 201

    @app.post("/api/admin/attendance")
    @role_required("admin")
    def admin_set_attendance():
        d = payload()
        try: uid, sid = int(d.get("student_id")), int(d.get("subject_id"))
        except (TypeError, ValueError): abort(400, description="Choose a valid student and subject.")
        if not row("SELECT id FROM users WHERE id=? AND role='student'", (uid,)):
            abort(400, description="Student not found.")
        sid = subject_exists(sid)
        attended, total = d.get("attended"), d.get("total")
        if type(attended) is not int or type(total) is not int or not 0 <= attended <= total <= 10000:
            abort(400, description="Attended and total must be valid counts; attended cannot exceed total.")
        execute("""INSERT INTO attendance(user_id,subject_id,attended,total) VALUES (?,?,?,?)
            ON CONFLICT(user_id,subject_id) DO UPDATE SET attended=excluded.attended,total=excluded.total""",
            (uid,sid,attended,total))
        return jsonify(ok=True)

    @app.post("/api/admin/tasks")
    @role_required("admin")
    def admin_create_task():
        d = payload()
        try: uid = int(d.get("student_id"))
        except (TypeError, ValueError): abort(400, description="Choose a valid student.")
        if not row("SELECT id FROM users WHERE id=? AND role='student'", (uid,)):
            abort(400, description="Student not found.")
        title = required_string(d, "title", 140)
        due = iso_date(d.get("due_date"), "due date", optional=True)
        execute("INSERT INTO tasks(user_id,title,due_date) VALUES (?,?,?)", (uid,title,due))
        return jsonify(ok=True), 201

    @app.cli.command("create-admin")
    def create_admin():
        """Securely create an admin account (not available from public registration)."""
        name = click.prompt("Admin name")
        email = click.prompt("Admin email").strip().lower()
        password = click.prompt("Password (min 8 characters)", hide_input=True, confirmation_prompt=True)
        if len(password) < 8 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise click.ClickException("Use a valid email and password of at least 8 characters.")
        try:
            execute("INSERT INTO users(name,email,roll_number,password_hash,role) VALUES (?,?,?,?,?)",
                    (name,email,None,generate_password_hash(password),"admin"))
        except sqlite3.IntegrityError:
            raise click.ClickException("Email is already in use.")
        click.echo("Admin account created.")

    @app.cli.command("seed-demo")
    def seed_demo():
        """Add clearly labeled fictitious example subjects, schedule, notices and events."""
        subjects_to_seed = [
            ("Data Structures & Algorithms", "DSA", "Demo Faculty"),
            ("Digital Electronics", "DE", "Demo Faculty"),
            ("Computer Organization", "COA", "Demo Faculty"),
            ("Discrete Structures & Logic", "DSTL", "Demo Faculty"),
            ("Python Programming", "PY", "Demo Faculty"),
            ("Technical Communication", "TC", "Demo Faculty"),
        ]
        for name, code, teacher in subjects_to_seed:
            execute("INSERT OR IGNORE INTO subjects(name,code,faculty) VALUES (?,?,?)", (name,code,teacher))
        for day, start, end, code, room in [
            ("Monday","09:00","10:00","DSA","Lab 201"),
            ("Monday","10:15","11:15","DE","Room 102"),
            ("Monday","11:30","12:30","PY","Lab 203"),
            ("Tuesday","09:00","10:00","COA","Room 101"),
            ("Tuesday","10:15","11:15","DSTL","Room 104"),
            ("Wednesday","09:00","10:00","PY","Lab 203"),
            ("Wednesday","10:15","11:15","TC","Room 107"),
            ("Thursday","09:00","10:00","DE","Room 102"),
            ("Thursday","10:15","11:15","DSA","Lab 201"),
            ("Friday","09:00","10:00","COA","Room 101"),
            ("Friday","10:15","11:15","DSTL","Room 104"),
        ]:
            subject = row("SELECT id FROM subjects WHERE code=?", (code,))
            exists = row("SELECT id FROM timetable WHERE day=? AND start_time=? AND subject_id=?", (day,start,subject["id"]))
            if not exists:
                execute("INSERT INTO timetable(day,start_time,end_time,subject_id,room) VALUES (?,?,?,?,?)",
                        (day,start,end,subject["id"],room))
        # A demo admin is used only as the creator of sample public content. It cannot log in.
        admin = row("SELECT id FROM users WHERE email=?", ("demo-content@invalid.local",))
        if not admin:
            cur = execute("INSERT INTO users(name,email,roll_number,password_hash,role) VALUES (?,?,?,?,?)",
                          ("Attendance Manager Demo", "demo-content@invalid.local",None,generate_password_hash(secrets.token_urlsafe(32)),"admin"))
            admin = {"id": cur.lastrowid}
        if not row("SELECT id FROM announcements WHERE title='Demo: Welcome to Attendance Manager'"):
            execute("INSERT INTO announcements(title,body,priority,created_by) VALUES (?,?,?,?)",
                    ("Demo: Welcome to Attendance Manager", "This is sample content for the mini-project demo, not an official college notice.", "normal", admin["id"]))
        if not row("SELECT id FROM events WHERE title='Demo: Campus Tech Meetup'"):
            upcoming = (datetime.now() + timedelta(days=7)).replace(hour=14,minute=0,second=0,microsecond=0)
            execute("INSERT INTO events(title,description,location,starts_at,created_by) VALUES (?,?,?,?,?)",
                    ("Demo: Campus Tech Meetup", "Fictional event added for demonstration only.","Demo Auditorium",upcoming.strftime("%Y-%m-%dT%H:%M"),admin["id"]))
        click.echo("Demo content added. None of these entries represent official college records.")

    return app


app = create_app()

if __name__ == "__main__":
    app.run(port=5000, debug=os.environ.get("FLASK_DEBUG") == "1")

# Attendance Manager — Student Attendance & Academic Workspace

**KCC Institute of Technology | B.Tech CSE Mini Project | Academic Year 2026–2027**  
**Project guide:** Mr. Azhar Ahmed

A working **student website + admin dashboard** based on the project synopsis. It uses **HTML, CSS, JavaScript, Flask (Python), and SQLite**. The synopsis also proposes a Kotlin Android app; **that Android app is not included in this website package**, but it can later reuse these Flask REST APIs.

## Features implemented

| Student website | Admin website |
| --- | --- |
| Student registration and secure login | Separate admin login |
| Personalized dashboard | Admin statistics dashboard |
| Daily and weekly timetable | Add/edit/remove subjects and timetable entries |
| Add, complete, delete assignments | Create student accounts with temporary passwords |
| Manually update subject-wise attendance | Assign assignments to one student or all students |
| View announcements and events | Enter/update attendance for each student and subject |
| Create, finish and delete reminders | Create student-specific reminders |
| View/edit profile | View assignment, attendance and reminder registers |
| Role-based student access | Publish/edit/remove announcements and campus events |
| — | View and remove registered student accounts |

**Important:** No official college database, official attendance sync, live college notifications, or push notifications are connected. The optional demo data is **fictional and clearly labelled**. Reminders are displayed within the website, not pushed to your phone. While the website is open, it checks for new announcements approximately once per minute.

## Start on macOS (MacBook M2 / Apple Silicon)

**Easy option:** Double-click `Start_Attendance_Manager.command` (or run `bash Start_Attendance_Manager.command` in Terminal if macOS blocks it), then open http://127.0.0.1:5000. First launch installs Flask and adds clearly labelled demo content; it needs internet access for the package install. The following manual steps are another option.

Open **Terminal** in the unzipped `Attendance_Manager` folder.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m flask --app app seed-demo
python app.py
```

Open **http://127.0.0.1:5000** in Brave, Chrome or Safari.

1. Click **Create an account** to register yourself as a student (your real roll number is accepted).
2. Explore the student dashboard; demo timetable, subjects, a sample notice and a sample event should appear.
3. To create an administrator account, **stop the server with Control+C**, then run:

   ```bash
   python -m flask --app app create-admin
   python app.py
   ```

4. Log in with the admin email and password you chose. Add student accounts, assign work to one or all students, record attendance, create student reminders, publish notices, create events, and manage subjects and schedules from Academic records and the other admin sections.
5. Open **Academic records** in the admin sidebar to add student accounts, assign an assignment to one student or all students, record/update subject-wise attendance, and create student-specific reminders.
6. Log back in as a student to view the assigned work, attendance figures, notices, events, and reminders.

**If `python3` is missing:** install a current Python 3 release from python.org, then retry. **If port 5000 is in use on macOS:** start with `python -m flask --app app run --port 5050` and open http://127.0.0.1:5050 instead.

The database is created automatically in `instance/campusconnect.sqlite3`. This internal filename is retained from the earlier build so existing local CampusConnect databases remain compatible if you replace the old project files. The app also creates a local `instance/secret.key` on first run. **Do not upload or commit the `instance` folder to GitHub.**

## Run tests

After installing Flask:

```bash
python -m unittest discover -s tests -v
```

These integration tests cover authentication, CSRF, student/admin permissions, assignments, tasks, and attendance validation.

## How it works

```text
Browser (HTML/CSS/JavaScript)
             |
         Flask API
             |
       SQLite database
```

- `app.py`: server, authentication, role-protected admin/student REST APIs, seed-demo and create-admin commands.
- `schema.sql`: all database tables and indexes.
- `templates/`: sign-in, registration, and dashboard HTML.
- `static/styles.css`: responsive blue + green UI.
- `static/app.js`: website navigation and functionality.
- `static/auth.js`: authentication form submission.
- `static/attendance-manager-logo.svg`: your minimalist Attendance Manager logo.
- `tests/`: integration checks.

## Project notes / next steps

- The login flow hashes passwords and stores a session cookie; browser writes require a CSRF token.
- Registration creates **students only**. Admins are added with a local CLI command to avoid anyone self-registering as administrator.
- Attendance can be manually entered by students or recorded/updated by an administrator in the Academic records section. It is not imported from an official college system.
- Future Android work: build Kotlin Android screens that call `/api/...` endpoints (for Android use, adapt authentication appropriately for mobile; browser CSRF/session should not be blindly copied).
- For real deployment, use HTTPS, protect the database/backups, configure production sessions, add rate limiting, email verification and password reset, and review institutional consent/data protection requirements. The Flask development server is **not** a production server.

## Academic project team

| Name | Roll number |
| --- | --- |
| Anusha Yadav (Team Leader) | 2504920100154 |
| Harsh Kumar Mishra | 2504920100256 |
| Divya Singh | 2504921520081 |
| Aman Chaubey | 2504920100088 |
| Shahil Yadav | 2504920100561 |

**Project:** Attendance Manager  
**College:** KCC Institute of Technology  
**Guide:** Mr. Azhar Ahmed

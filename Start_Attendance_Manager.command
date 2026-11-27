#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null; then
  echo "Python 3 is required. Install it from python.org first."
  read -r -p "Press Enter to close..." _
  exit 1
fi
first_launch=0
if [ ! -f "instance/campusconnect.sqlite3" ]; then first_launch=1; fi
if [ ! -d .venv ]; then
  echo "Creating the local Python environment..."
  python3 -m venv .venv
fi
source .venv/bin/activate
echo "Installing / checking Flask..."
python -m pip install -r requirements.txt
if [ "$first_launch" = "1" ]; then
  echo "Adding clearly labelled sample data for your first demo..."
  python -m flask --app app seed-demo
fi
echo ""
echo "Attendance Manager is starting. Open http://127.0.0.1:5000 in your browser."
echo "Press Control+C here to stop the website."
python app.py

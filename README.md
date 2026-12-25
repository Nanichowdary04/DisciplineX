# DisciplineX

A habit-tracking web app built with Flask. Each user signs in to their own habits, checks them off day by day, and sees their progress in charts.

## Features

- **Accounts:** sign-up and login with hashed passwords (Flask-Login, Werkzeug)
- **Habits:** add, edit and delete habits, and choose which weekdays each one applies to
- **Consistency calendar:** a day-by-day completion history for each month
- **Analytics:** points, completion rate and a 7-day trend, drawn with Chart.js
- **Habit assistant:** a simple chat with built-in replies (no external AI service)

## Tech stack

Python, Flask, SQLite, JavaScript, Bootstrap, Chart.js

## Run it locally

```bash
git clone https://github.com/Nanichowdary04/DisciplineX.git
cd DisciplineX
pip install -r requirements.txt
python app.py
```

Open http://localhost:5000 and create an account. The SQLite database is created on first run.

## Configuration

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Signs login sessions. Set it for any deployment. Without it, a random key is generated and kept in a git-ignored `.secret_key` file. |

## Project structure

| Path | Contents |
|---|---|
| `app.py` | Routes, authentication, database setup and JSON API |
| `templates/` | Login page and dashboard |
| `static/` | Styles, scripts and images |

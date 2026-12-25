import os
import secrets
import sqlite3
import time
from flask import Flask, render_template, request, jsonify, redirect, url_for, session, flash
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, timedelta, date

app = Flask(__name__)
def _load_secret_key():
    """Key that signs login sessions.

    Set SECRET_KEY in the environment for any deployment. Without it, a random key is
    created once and kept in a local, git-ignored .secret_key file, so sessions survive
    restarts and every worker process uses the same key.
    """
    key = os.environ.get("SECRET_KEY", "").strip()
    if key:
        return key
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".secret_key")
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        for _ in range(50):  # another worker may still be writing it
            with open(path, "r", encoding="utf-8") as f:
                key = f.read().strip()
            if key:
                return key
            time.sleep(0.05)
        raise RuntimeError(".secret_key exists but is empty; delete it and restart")
    key = secrets.token_hex(32)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(key)
    return key


app.secret_key = _load_secret_key()
DB_NAME = "habits.db"

login_manager = LoginManager()
login_manager.init_app(app)
login_manager.login_view = 'login_page'

# ── User Model ──────────────────────────────────────────────────────────────

class User(UserMixin):
    def __init__(self, id, username, email):
        self.id = id
        self.username = username
        self.email = email

@login_manager.user_loader
def load_user(user_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM users WHERE id = ?', (user_id,))
    row = cursor.fetchone()
    conn.close()
    if row:
        return User(row['id'], row['username'], row['email'])
    return None

# ── DB Helpers ──────────────────────────────────────────────────────────────

def get_db_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()

    # Users table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    ''')

    # Tasks table (user scoped) with days selection column
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            points INTEGER DEFAULT 10,
            completed INTEGER DEFAULT 0,
            completed_at TEXT DEFAULT NULL,
            created_at TEXT NOT NULL,
            days TEXT NOT NULL DEFAULT 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday',
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    ''')

    # Migration check: check if days column exists in tasks table, if not alter the table
    cursor.execute("PRAGMA table_info(tasks)")
    columns = [row['name'] for row in cursor.fetchall()]
    if columns and 'days' not in columns:
        cursor.execute("ALTER TABLE tasks ADD COLUMN days TEXT NOT NULL DEFAULT 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday'")

    # Drop old timetable table if it exists since we've removed it
    cursor.execute("DROP TABLE IF EXISTS timetable")

    # Habit Completions table for spreadsheet tracking
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS habit_completions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            task_id INTEGER NOT NULL,
            date TEXT NOT NULL,
            completed INTEGER NOT NULL DEFAULT 1,
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE,
            UNIQUE(task_id, date)
        )
    ''')

    conn.commit()
    conn.close()

init_db()

# ── Auth Routes ─────────────────────────────────────────────────────────────

@app.route('/login', methods=['GET'])
def login_page():
    if current_user.is_authenticated:
        return redirect(url_for('index'))
    return render_template('login.html')

@app.route('/register', methods=['GET'])
def register_page():
    if current_user.is_authenticated:
        return redirect(url_for('index'))
    return render_template('login.html', show_register=True)

@app.route('/api/auth/register', methods=['POST'])
def api_register():
    data = request.json or {}
    username = data.get('username', '').strip()
    email    = data.get('email', '').strip() or f"{username}@auratracker.local"
    password = data.get('password', '')

    if not username or not password:
        return jsonify({'error': 'Username and password are required'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400

    password_hash = generate_password_hash(password)
    created_at = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            'INSERT INTO users (username, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
            (username, email, password_hash, created_at)
        )
        conn.commit()
        user_id = cursor.lastrowid
        conn.close()
        user = User(user_id, username, email)
        login_user(user, remember=True)
        return jsonify({'message': 'Account created! Welcome, ' + username, 'username': username}), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username already exists. Try signing in.'}), 409

@app.route('/api/auth/login', methods=['POST'])
def api_login():
    data = request.json or {}
    # Accept 'username' or 'identifier'
    identifier = (data.get('username') or data.get('identifier') or '').strip()
    password   = data.get('password', '')

    if not identifier or not password:
        return jsonify({'error': 'Username and password are required'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM users WHERE username = ? OR email = ?', (identifier, identifier))
    row = cursor.fetchone()
    conn.close()

    if row and check_password_hash(row['password_hash'], password):
        user = User(row['id'], row['username'], row['email'])
        login_user(user, remember=True)
        return jsonify({'message': 'Welcome back, ' + row['username'] + '!', 'username': row['username']})
    return jsonify({'error': 'Invalid username or password'}), 401

@app.route('/api/auth/logout', methods=['POST'])
@login_required
def api_logout():
    logout_user()
    return jsonify({'message': 'Logged out'})

@app.route('/api/auth/me', methods=['GET'])
@login_required
def api_me():
    return jsonify({'id': current_user.id, 'username': current_user.username, 'email': current_user.email})

# ── Main App Route ───────────────────────────────────────────────────────────

@app.route('/')
@login_required
def index():
    return render_template('index.html')

# ── Task Routes ───────────────────────────────────────────────────────────────

@app.route('/api/tasks', methods=['GET'])
@login_required
def get_tasks():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM tasks WHERE user_id = ? ORDER BY id ASC', (current_user.id,))
    rows = cursor.fetchall()
    
    if len(rows) == 0:
        # Seed default tasks
        default_habits = [
            "Wake up at 05:00 ⏰",
            "Gym 💪",
            "Drink More Water 💧",
            "Reading / Learning 📖",
            "Day Planning 📝",
            "Budget Tracking 💰",
            "Project Work 🎯",
            "Healthy Eating 🥗",
            "Social Media Detox 🌿",
            "Goal Journaling 📓",
            "Cold Shower 🚿"
        ]
        created_at = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        for h in default_habits:
            cursor.execute(
                'INSERT INTO tasks (user_id, title, created_at) VALUES (?,?,?)',
                (current_user.id, h, created_at)
            )
        conn.commit()
        
        # Re-fetch tasks
        cursor.execute('SELECT * FROM tasks WHERE user_id = ? ORDER BY id ASC', (current_user.id,))
        rows = cursor.fetchall()

    tasks = []
    for row in rows:
        task = dict(row)
        # Parse comma-separated days back to a list of day strings
        task['days'] = [d.strip() for d in task['days'].split(',') if d.strip()]
        tasks.append(task)
    conn.close()
    return jsonify(tasks)

@app.route('/api/chat', methods=['POST'])
@login_required
def ai_chat():
    data = request.json or {}
    msg = data.get('message', '').lower()
    
    reply = "I'm a simulated AI for this dashboard! To get real ChatGPT responses, you will need to connect an OpenAI API key in `app.py`. Keep pushing towards your goals! 💪"
    
    if "motivate" in msg or "motivation" in msg:
        reply = "You're doing amazing! Every habit you check off gets you one step closer to your goals. Don't give up! 🔥"
    elif "habit" in msg:
        reply = "Habits are the compound interest of self-improvement. Getting 1% better every day counts for a lot in the long run!"
    elif "hi" in msg or "hello" in msg:
        reply = "Hello! I am your Habit AI. How can I assist you with your productivity today?"
        
    return jsonify({'reply': reply})

@app.route('/api/tasks', methods=['POST'])
@login_required
def create_task():
    data = request.json
    title = data.get('title', '').strip()
    if not title:
        return jsonify({'error': 'Task title is required'}), 400
    description = data.get('description', '')
    points = int(data.get('points', 10))
    
    # Process selected days
    days_list = data.get('days', [])
    if not days_list:
        # Default to all days of the week if nothing was checked
        days_list = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    
    days_str = ",".join(days_list)
    created_at = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        'INSERT INTO tasks (user_id, title, description, points, completed, created_at, days) VALUES (?,?,?,?,0,?,?)',
        (current_user.id, title, description, points, created_at, days_str)
    )
    conn.commit()
    new_id = cursor.lastrowid
    conn.close()
    return jsonify({'id': new_id, 'message': 'Task created'}), 201

@app.route('/api/tasks/<int:task_id>/complete', methods=['POST'])
@login_required
def complete_task(task_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    completed_at = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute(
        'UPDATE tasks SET completed = 1, completed_at = ? WHERE id = ? AND user_id = ?',
        (completed_at, task_id, current_user.id)
    )
    conn.commit()
    affected = cursor.rowcount
    conn.close()
    if affected == 0:
        return jsonify({'error': 'Task not found'}), 404
    return jsonify({'message': 'Task marked complete'})

@app.route('/api/tasks/<int:task_id>/uncomplete', methods=['POST'])
@login_required
def uncomplete_task(task_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        'UPDATE tasks SET completed = 0, completed_at = NULL WHERE id = ? AND user_id = ?',
        (task_id, current_user.id)
    )
    conn.commit()
    affected = cursor.rowcount
    conn.close()
    if affected == 0:
        return jsonify({'error': 'Task not found'}), 404
    return jsonify({'message': 'Task marked incomplete'})

@app.route('/api/tasks/<int:task_id>', methods=['PUT'])
@login_required
def update_task(task_id):
    data = request.json
    new_title = data.get('title')
    if not new_title:
        return jsonify({'error': 'Title required'}), 400

    description = data.get('description', '')
    days_list = data.get('days', [])
    days_str = ','.join(days_list) if days_list else None

    conn = get_db_connection()
    cursor = conn.cursor()
    if days_str is not None:
        cursor.execute(
            'UPDATE tasks SET title = ?, description = ?, days = ? WHERE id = ? AND user_id = ?',
            (new_title, description, days_str, task_id, current_user.id)
        )
    else:
        cursor.execute(
            'UPDATE tasks SET title = ?, description = ? WHERE id = ? AND user_id = ?',
            (new_title, description, task_id, current_user.id)
        )
    conn.commit()
    affected = cursor.rowcount
    conn.close()
    if affected == 0:
        return jsonify({'error': 'Task not found'}), 404
    return jsonify({'success': True})

@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
@login_required
def delete_task(task_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('DELETE FROM tasks WHERE id = ? AND user_id = ?', (task_id, current_user.id))
    affected = cursor.rowcount
    if affected:
        cursor.execute('DELETE FROM habit_completions WHERE task_id = ?', (task_id,))
    conn.commit()
    conn.close()
    if affected == 0:
        return jsonify({'error': 'Task not found'}), 404
    return jsonify({'message': 'Task deleted'})

@app.route('/api/tasks/points', methods=['GET'])
@login_required
def get_total_points():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT COALESCE(SUM(points),0) as total FROM tasks WHERE user_id=? AND completed=1', (current_user.id,))
    total = cursor.fetchone()['total']
    cursor.execute('SELECT COUNT(*) as cnt FROM tasks WHERE user_id=?', (current_user.id,))
    total_tasks = cursor.fetchone()['cnt']
    cursor.execute('SELECT COUNT(*) as cnt FROM tasks WHERE user_id=? AND completed=1', (current_user.id,))
    completed_tasks = cursor.fetchone()['cnt']
    conn.close()
    return jsonify({'total_points': total, 'completed_tasks': completed_tasks, 'total_tasks': total_tasks})

# ── Task Analytics Route ──────────────────────────────────────────────────────

@app.route('/api/analytics/tasks', methods=['GET'])
@login_required
def task_analytics():
    conn = get_db_connection()
    cursor = conn.cursor()

    uid = current_user.id

    # Points earned per day for the last 7 days
    end_date = datetime.now()
    dates = [(end_date - timedelta(days=i)).strftime('%Y-%m-%d') for i in range(6, -1, -1)]
    day_labels = [(end_date - timedelta(days=i)).strftime('%a') for i in range(6, -1, -1)]

    points_per_day = []
    tasks_per_day = []
    for d in dates:
        cursor.execute(
            "SELECT COALESCE(SUM(points),0) as pts, COUNT(*) as cnt FROM tasks "
            "WHERE user_id=? AND completed=1 AND DATE(completed_at)=?",
            (uid, d)
        )
        row = cursor.fetchone()
        points_per_day.append(row['pts'])
        tasks_per_day.append(row['cnt'])

    # Overall stats
    cursor.execute('SELECT COUNT(*) as cnt FROM tasks WHERE user_id=?', (uid,))
    total_tasks = cursor.fetchone()['cnt']

    cursor.execute('SELECT COUNT(*) as cnt FROM tasks WHERE user_id=? AND completed=1', (uid,))
    completed_tasks = cursor.fetchone()['cnt']

    cursor.execute('SELECT COALESCE(SUM(points),0) as total FROM tasks WHERE user_id=? AND completed=1', (uid,))
    total_points = cursor.fetchone()['total']

    pending_tasks = total_tasks - completed_tasks
    completion_rate = round((completed_tasks / total_tasks * 100), 1) if total_tasks > 0 else 0

    # Top 5 highest-point tasks completed
    cursor.execute(
        'SELECT title, points FROM tasks WHERE user_id=? AND completed=1 ORDER BY points DESC LIMIT 5',
        (uid,)
    )
    top_tasks = [dict(r) for r in cursor.fetchall()]

    # Category breakdown by task point levels
    cursor.execute(
        'SELECT COALESCE(SUM(points),0) as pts FROM tasks WHERE user_id=? AND completed=1 AND points >= 50',
        (uid,)
    )
    high_pts = cursor.fetchone()['pts']
    cursor.execute(
        'SELECT COALESCE(SUM(points),0) as pts FROM tasks WHERE user_id=? AND completed=1 AND points BETWEEN 20 AND 49',
        (uid,)
    )
    mid_pts = cursor.fetchone()['pts']
    cursor.execute(
        'SELECT COALESCE(SUM(points),0) as pts FROM tasks WHERE user_id=? AND completed=1 AND points < 20',
        (uid,)
    )
    low_pts = cursor.fetchone()['pts']

    conn.close()

    return jsonify({
        'day_labels': day_labels,
        'points_per_day': points_per_day,
        'tasks_per_day': tasks_per_day,
        'total_tasks': total_tasks,
        'completed_tasks': completed_tasks,
        'pending_tasks': pending_tasks,
        'total_points': total_points,
        'completion_rate': completion_rate,
        'top_tasks': top_tasks,
        'points_distribution': {
            'labels': ['High (50+)', 'Medium (20-49)', 'Low (<20)'],
            'values': [high_pts, mid_pts, low_pts]
        }
    })

# ── Habit Completions API ─────────────────────────────────────────────────────

@app.route('/api/completions', methods=['GET'])
@login_required
def get_completions():
    month_str = request.args.get('month') # e.g. '2026-11'
    if not month_str:
        return jsonify({'error': 'month parameter required'}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT task_id, date, completed FROM habit_completions WHERE user_id = ? AND date LIKE ?",
        (current_user.id, month_str + '%')
    )
    rows = cursor.fetchall()
    conn.close()
    
    return jsonify([dict(r) for r in rows])

@app.route('/api/completions/toggle', methods=['POST'])
@login_required
def toggle_completion():
    data = request.json
    task_id = data.get('task_id')
    date_str = data.get('date')
    completed = data.get('completed', 1)
    
    if not task_id or not date_str:
        return jsonify({'error': 'task_id and date are required'}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute('SELECT 1 FROM tasks WHERE id = ? AND user_id = ?', (task_id, current_user.id))
    if cursor.fetchone() is None:
        conn.close()
        return jsonify({'error': 'Task not found'}), 404

    if completed:
        cursor.execute(
            'INSERT INTO habit_completions (user_id, task_id, date, completed) VALUES (?,?,?,1) '
            'ON CONFLICT(task_id, date) DO UPDATE SET completed=1',
            (current_user.id, task_id, date_str)
        )
    else:
        cursor.execute(
            'DELETE FROM habit_completions WHERE user_id=? AND task_id=? AND date=?',
            (current_user.id, task_id, date_str)
        )
    
    conn.commit()
    conn.close()
    return jsonify({'message': 'success'})

if __name__ == '__main__':
    app.run(debug=True, port=5000)

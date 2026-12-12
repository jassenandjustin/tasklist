import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const dataDir = process.env.DATA_DIR || path.resolve('data');
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'tasklist.db'));

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (habit_id, date)
  );

  CREATE TABLE IF NOT EXISTS todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'personal' CHECK (type IN ('personal', 'work')),
    due_date TEXT,
    completed_date TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(date);
  CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed_date);
`);

export function todayIn(tz) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export const APP_TZ = process.env.APP_TZ || 'Asia/Shanghai';

export function today() {
  return todayIn(APP_TZ);
}

/* ---------- habits ---------- */

function shiftDate(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function listHabits(date = today()) {
  const habits = db
    .prepare(
      `SELECT h.id, h.name, h.note, h.start_date,
              CASE WHEN l.date IS NULL THEN 0 ELSE 1 END AS checked_today,
              (SELECT COUNT(*) FROM habit_logs x WHERE x.habit_id = h.id) AS total_checkins
         FROM habits h
         LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.date = ?
        ORDER BY h.start_date ASC, h.id ASC`,
    )
    .all(date);

  const logRows = db
    .prepare('SELECT habit_id, date FROM habit_logs WHERE date <= ? ORDER BY date DESC')
    .all(date);
  const logsByHabit = new Map();
  for (const row of logRows) {
    if (!logsByHabit.has(row.habit_id)) logsByHabit.set(row.habit_id, new Set());
    logsByHabit.get(row.habit_id).add(row.date);
  }

  return habits.map((h) => {
    const dates = logsByHabit.get(h.id) || new Set();
    const checkedToday = Boolean(h.checked_today);

    let cursor = checkedToday ? date : shiftDate(date, -1);
    let streak = 0;
    while (dates.has(cursor)) {
      streak += 1;
      cursor = shiftDate(cursor, -1);
    }

    const last14 = [];
    for (let i = 13; i >= 0; i -= 1) {
      const day = shiftDate(date, -i);
      last14.push(day >= h.start_date && dates.has(day) ? 1 : 0);
    }

    return { ...h, checked_today: checkedToday, streak, last14 };
  });
}

export function getHabit(id) {
  return db.prepare('SELECT * FROM habits WHERE id = ?').get(id);
}

export function createHabit({ name, note, start_date }) {
  const info = db
    .prepare('INSERT INTO habits (name, note, start_date) VALUES (?, ?, ?)')
    .run(name, note, start_date);
  return getHabit(info.lastInsertRowid);
}

export function updateHabit(id, { name, note, start_date }) {
  db.prepare('UPDATE habits SET name = ?, note = ?, start_date = ? WHERE id = ?').run(
    name,
    note,
    start_date,
    id,
  );
  return getHabit(id);
}

export function deleteHabit(id) {
  return db.prepare('DELETE FROM habits WHERE id = ?').run(id).changes;
}

export function setHabitChecked(id, date, checked) {
  if (checked) {
    db.prepare('INSERT OR IGNORE INTO habit_logs (habit_id, date) VALUES (?, ?)').run(id, date);
  } else {
    db.prepare('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?').run(id, date);
  }
  return listHabits(date).find((h) => h.id === id);
}

export function habitHistory(id, limit = 60) {
  return db
    .prepare('SELECT date FROM habit_logs WHERE habit_id = ? ORDER BY date DESC LIMIT ?')
    .all(id, limit);
}

/* ---------- todos ---------- */

export function listTodos(date = today()) {
  return db
    .prepare(
      `SELECT id, title, type, due_date,
              completed_date,
              CASE WHEN completed_date = ? THEN 1 ELSE 0 END AS done_today
         FROM todos
        ORDER BY COALESCE(due_date, '9999-12-31') ASC, id ASC`,
    )
    .all(date);
}

export function getTodo(id) {
  return db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
}

export function createTodo({ title, type, due_date }) {
  const info = db
    .prepare('INSERT INTO todos (title, type, due_date) VALUES (?, ?, ?)')
    .run(title, type, due_date);
  return getTodo(info.lastInsertRowid);
}

export function updateTodo(id, { title, type, due_date }) {
  db.prepare('UPDATE todos SET title = ?, type = ?, due_date = ? WHERE id = ?').run(
    title,
    type,
    due_date,
    id,
  );
  return getTodo(id);
}

export function deleteTodo(id) {
  return db.prepare('DELETE FROM todos WHERE id = ?').run(id).changes;
}

export function setTodoDone(id, date, done) {
  db.prepare('UPDATE todos SET completed_date = ? WHERE id = ?').run(done ? date : null, id);
  return getTodo(id);
}

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  today,
  listHabits,
  getHabit,
  createHabit,
  updateHabit,
  deleteHabit,
  setHabitChecked,
  habitHistory,
  listTodos,
  getTodo,
  createTodo,
  updateTodo,
  deleteTodo,
  setTodoDone,
} from './db.js';

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

function requireText(value, field, max = 120) {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${field}不能为空`);
  const v = value.trim();
  if (v.length > max) throw new HttpError(400, `${field}不能超过 ${max} 个字符`);
  return v;
}

function requireDate(value, field, { optional = false } = {}) {
  if (optional && (value === null || value === undefined || value === '')) return null;
  if (!isDate(value)) throw new HttpError(400, `${field}格式应为 YYYY-MM-DD`);
  return value;
}

function optionalText(value, max = 500) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string') throw new HttpError(400, 'note 格式不正确');
  return value.trim().slice(0, max);
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1e6) throw new HttpError(413, '请求体过大');
  }
  if (!raw) return {};
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new HttpError(400, '请求体不是合法的 JSON 对象');
  }
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function habitPayload(body) {
  return {
    name: requireText(body.name, '打卡名称'),
    note: optionalText(body.note),
    start_date: requireDate(body.start_date, '起始日期'),
  };
}

function todoPayload(body) {
  const type = body.type === undefined ? 'personal' : body.type;
  if (type !== 'personal' && type !== 'work') throw new HttpError(400, '类型只能是个人或工作');
  return {
    title: requireText(body.title, '待办内容'),
    type,
    due_date: requireDate(body.due_date, '完成日期', { optional: true }),
  };
}

async function handleApi(req, res, url) {
  const { method } = req;
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const [resource, id, action] = parts;

  if (resource === 'health' && method === 'GET') return send(res, 200, { ok: true });

  if (resource === 'state' && method === 'GET') {
    return send(res, 200, { today: today(), habits: listHabits(), todos: listTodos() });
  }

  if (resource === 'habits') {
    if (!id) {
      if (method === 'GET') return send(res, 200, listHabits());
      if (method === 'POST') {
        const body = habitPayload(await readJson(req));
        return send(res, 201, createHabit(body));
      }
    } else {
      const habitId = Number(id);
      if (!Number.isInteger(habitId) || habitId <= 0) throw new HttpError(400, '无效的打卡 ID');

      if (action === 'check' && method === 'POST') {
        if (!getHabit(habitId)) throw new HttpError(404, '打卡项目不存在');
        const body = await readJson(req);
        const date = body.date === undefined ? today() : requireDate(body.date, '日期');
        const checked = body.checked === undefined ? true : Boolean(body.checked);
        return send(res, 200, setHabitChecked(habitId, date, checked));
      }
      if (action === 'history' && method === 'GET') {
        if (!getHabit(habitId)) throw new HttpError(404, '打卡项目不存在');
        return send(res, 200, habitHistory(habitId));
      }
      if (!action) {
        if (method === 'GET') {
          const habit = getHabit(habitId);
          if (!habit) throw new HttpError(404, '打卡项目不存在');
          return send(res, 200, habit);
        }
        if (method === 'PUT') {
          if (!getHabit(habitId)) throw new HttpError(404, '打卡项目不存在');
          return send(res, 200, updateHabit(habitId, habitPayload(await readJson(req))));
        }
        if (method === 'DELETE') {
          if (!deleteHabit(habitId)) throw new HttpError(404, '打卡项目不存在');
          return send(res, 200, { ok: true });
        }
      }
    }
  }

  if (resource === 'todos') {
    if (!id) {
      if (method === 'GET') return send(res, 200, listTodos());
      if (method === 'POST') {
        const body = todoPayload(await readJson(req));
        return send(res, 201, createTodo(body));
      }
    } else {
      const todoId = Number(id);
      if (!Number.isInteger(todoId) || todoId <= 0) throw new HttpError(400, '无效的待办 ID');

      if (action === 'done' && method === 'POST') {
        if (!getTodo(todoId)) throw new HttpError(404, '待办不存在');
        const body = await readJson(req);
        const date = body.date === undefined ? today() : requireDate(body.date, '日期');
        const done = body.done === undefined ? true : Boolean(body.done);
        return send(res, 200, setTodoDone(todoId, date, done));
      }
      if (!action) {
        if (method === 'GET') {
          const todo = getTodo(todoId);
          if (!todo) throw new HttpError(404, '待办不存在');
          return send(res, 200, todo);
        }
        if (method === 'PUT') {
          if (!getTodo(todoId)) throw new HttpError(404, '待办不存在');
          return send(res, 200, updateTodo(todoId, todoPayload(await readJson(req))));
        }
        if (method === 'DELETE') {
          if (!deleteTodo(todoId)) throw new HttpError(404, '待办不存在');
          return send(res, 200, { ok: true });
        }
      }
    }
  }

  throw new HttpError(404, '接口不存在');
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const file = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else {
      await serveStatic(req, res, url);
    }
  } catch (err) {
    if (res.headersSent) return res.end();
    if (err instanceof HttpError) return send(res, err.status, { error: err.message });
    console.error(err);
    send(res, 500, { error: '服务器内部错误' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Tasklist running at http://localhost:${PORT} (today=${today()})`);
});

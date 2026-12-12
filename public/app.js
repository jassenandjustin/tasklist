const state = {
  today: '',
  habits: [],
  todos: [],
  auth: { enabled: false, loggedIn: true },
  homeFilter: 'all',
  adminFilter: 'all',
  showDone: false,
};

const els = {
  views: {
    today: document.getElementById('view-today'),
    habits: document.getElementById('view-habits'),
    todos: document.getElementById('view-todos'),
  },
  tabs: [...document.querySelectorAll('.tab')],
  heroDate: document.getElementById('hero-date'),
  heroTitle: document.getElementById('hero-title'),
  heroSub: document.getElementById('hero-sub'),
  heroPercent: document.getElementById('hero-percent'),
  ring: document.getElementById('ring-value'),

  habitPendingList: document.getElementById('habit-pending-list'),
  habitEmpty: document.getElementById('habit-empty'),
  habitPendingSub: document.getElementById('habit-pending-sub'),

  todoPendingList: document.getElementById('todo-pending-list'),
  todoEmpty: document.getElementById('todo-empty'),
  todoPendingSub: document.getElementById('todo-pending-sub'),
  todoHomeFilter: document.getElementById('todo-home-filter'),

  habitGrid: document.getElementById('habit-grid'),
  habitAdminEmpty: document.getElementById('habit-admin-empty'),
  todoTable: document.getElementById('todo-table'),
  todoAdminEmpty: document.getElementById('todo-admin-empty'),
  todoAdminFilter: document.getElementById('todo-admin-filter'),
  showDone: document.getElementById('show-done'),

  habitDialog: document.getElementById('habit-dialog'),
  habitForm: document.getElementById('habit-form'),
  habitDialogTitle: document.getElementById('habit-dialog-title'),
  habitName: document.getElementById('habit-name'),
  habitNote: document.getElementById('habit-note'),
  habitStart: document.getElementById('habit-start'),

  todoDialog: document.getElementById('todo-dialog'),
  todoForm: document.getElementById('todo-form'),
  todoDialogTitle: document.getElementById('todo-dialog-title'),
  todoTitle: document.getElementById('todo-title'),
  todoDue: document.getElementById('todo-due'),

  confirmDialog: document.getElementById('confirm-dialog'),
  confirmTitle: document.getElementById('confirm-title'),
  confirmText: document.getElementById('confirm-text'),
  confirmOk: document.getElementById('confirm-ok'),

  account: document.getElementById('account'),
  logoutBtn: document.getElementById('logout-btn'),
  loginGate: document.getElementById('login-gate'),
  loginForm: document.getElementById('login-form'),
  loginPassword: document.getElementById('login-password'),
  loginSubmit: document.getElementById('login-submit'),
  loginReveal: document.getElementById('login-reveal'),

  toast: document.getElementById('toast'),
};

/* ---------------- api ---------------- */

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ignore */
  }
  if (!res.ok) {
    const err = new Error(data?.error || `请求失败（${res.status}）`);
    err.status = res.status;
    if (res.status === 401 && !path.startsWith('/auth/')) {
      state.auth = { enabled: true, loggedIn: false };
      applyAuthUI();
    }
    throw err;
  }
  return data;
}

const canEdit = () => !state.auth.enabled || state.auth.loggedIn;

async function refresh() {
  const data = await api('/state');
  state.today = data.today;
  state.habits = data.habits.map((h) => ({ ...h }));
  state.todos = data.todos.map((t) => ({ ...t }));
  if (data.auth) state.auth = data.auth;
  applyAuthUI();
  render();
}

function applyAuthUI() {
  const needsLogin = state.auth.enabled && !state.auth.loggedIn;
  els.loginGate.hidden = !needsLogin;
  els.account.hidden = needsLogin;
  document.body.classList.toggle('is-guest', needsLogin);
  document.querySelectorAll('[data-action="add-habit"], [data-action="add-todo"]').forEach((btn) => {
    btn.classList.toggle('admin-only', needsLogin);
  });
  if (needsLogin) requestAnimationFrame(() => els.loginPassword.focus());
}

async function login(event) {
  event.preventDefault();
  clearFieldErrors(els.loginForm);
  const password = els.loginPassword.value;
  if (!password) return fieldError(els.loginPassword, 'password', '请输入密码');

  els.loginSubmit.disabled = true;
  els.loginSubmit.textContent = '验证中…';
  try {
    await api('/auth/login', { method: 'POST', body: { password } });
    els.loginForm.reset();
    await refresh();
    toast('已登录，欢迎回来');
  } catch (err) {
    els.loginPassword.classList.add('is-invalid');
    fieldError(els.loginPassword, 'password', err.message || '密码错误');
    els.loginGate.classList.remove('shake');
    void els.loginGate.offsetWidth;
    els.loginGate.classList.add('shake');
    els.loginPassword.select();
  } finally {
    els.loginSubmit.disabled = false;
    els.loginSubmit.textContent = '进入';
  }
}

async function logout() {
  try {
    await api('/auth/logout', { method: 'POST' });
  } catch {
    /* 即使请求失败也退回登录页 */
  }
  state.auth = { enabled: true, loggedIn: false };
  applyAuthUI();
  toast('已退出登录');
}

let refreshTimer = null;
function refreshSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => refresh().catch(showError), 120);
}

/* ---------------- helpers ---------------- */

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

function toDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addDays(s, n) {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round((toDate(b) - toDate(a)) / 86400000);
}

function formatDateCN(s) {
  const d = toDate(s);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

function shortDate(s) {
  const d = toDate(s);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

function esc(str) {
  return String(str ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

let toastTimer = null;
function toast(message, isError = false) {
  els.toast.textContent = message;
  els.toast.classList.toggle('is-error', isError);
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 2400);
}

function showError(err) {
  console.error(err);
  toast(err?.message || '操作失败', true);
}

const CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>';
const EDIT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l3 3"/></svg>';
const TRASH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>';

function typeBadge(type) {
  return type === 'work'
    ? '<span class="badge badge-work">工作</span>'
    : '<span class="badge badge-personal">个人</span>';
}

function dueBadge(todo) {
  if (!todo.due_date) return '';
  const diff = daysBetween(state.today, todo.due_date);
  if (!todo.completed_date && diff < 0) {
    return `<span class="badge badge-overdue">逾期 ${shortDate(todo.due_date)}</span>`;
  }
  if (!todo.completed_date && diff === 0) {
    return '<span class="badge badge-today">今天到期</span>';
  }
  return `<span class="badge badge-due">${shortDate(todo.due_date)} 截止</span>`;
}

function habitDueToday(habit) {
  return habit.start_date <= state.today;
}

/* ---------------- rendering ---------------- */

function render() {
  renderHero();
  renderHabitsHome();
  renderTodosHome();
  renderHabitsAdmin();
  renderTodosAdmin();
}

function renderHero() {
  const date = toDate(state.today);
  els.heroDate.textContent = `${formatDateCN(state.today)} · ${WEEKDAYS[date.getUTCDay()]}`;

  const hour = new Date().getHours();
  const greet = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 13 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  els.heroTitle.textContent = `${greet}，今天想坚持什么？`;

  const habitsToday = state.habits.filter(habitDueToday);
  const habitsDone = habitsToday.filter((h) => h.checked_today).length;
  const todosToday = state.todos.filter((t) => !t.completed_date || t.completed_date === state.today);
  const todosDone = todosToday.filter((t) => t.completed_date === state.today).length;

  const total = habitsToday.length + todosToday.length;
  const done = habitsDone + todosDone;
  const pendingHabits = habitsToday.length - habitsDone;
  const pendingTodos = todosToday.length - todosDone;

  if (total === 0) {
    els.heroSub.textContent = '还没有安排，添加一个打卡或待办开始今天吧。';
  } else if (done === total) {
    els.heroSub.textContent = `今天 ${total} 项已全部完成，了不起 🎉`;
  } else {
    const bits = [];
    if (pendingHabits) bits.push(`${pendingHabits} 项打卡`);
    if (pendingTodos) bits.push(`${pendingTodos} 项待办`);
    els.heroSub.textContent = `还有 ${bits.join('、')} 等你完成`;
  }

  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  els.heroPercent.textContent = `${percent}%`;
  const circumference = 2 * Math.PI * 50;
  els.ring.style.strokeDashoffset = String(circumference * (1 - percent / 100));
  // 0% 时不要留下圆头端点的小圆点
  els.ring.style.opacity = percent === 0 ? '0' : '1';
}

function habitItemHTML(habit, { showActions = true } = {}) {
  const checked = Boolean(habit.checked_today);
  const classes = ['habit-check', 'check', checked ? 'is-on' : ''].filter(Boolean).join(' ');
  return `
    <li class="item" data-habit-id="${habit.id}">
      <button class="${classes}" data-check-habit="${habit.id}" aria-pressed="${checked}"
              aria-label="${checked ? '取消今日打卡' : '今日打卡'}" title="${checked ? '取消今日打卡' : '今日打卡'}">
        ${CHECK_SVG}
      </button>
      <div class="item-main">
        <p class="item-title">${esc(habit.name)}</p>
        <p class="item-meta">
          ${habit.streak > 0 ? `<span class="badge badge-streak">连续 ${habit.streak} 天</span>` : ''}
          ${habit.note ? `<span class="note-text">${esc(habit.note)}</span>` : ''}
        </p>
      </div>
      ${
        showActions
          ? `<div class="item-actions">
               <button class="icon-btn" data-edit-habit="${habit.id}" title="修改" aria-label="修改打卡">${EDIT_SVG}</button>
               <button class="icon-btn danger" data-delete-habit="${habit.id}" title="删除" aria-label="删除打卡">${TRASH_SVG}</button>
             </div>`
          : ''
      }
    </li>`;
}

function renderHabitsHome() {
  const due = state.habits.filter(habitDueToday);
  const pending = due.filter((h) => !h.checked_today);

  els.habitPendingSub.textContent = due.length
    ? pending.length
      ? `${pending.length} 项待打卡 · 今日已完成 ${due.length - pending.length}/${due.length}`
      : `今天的 ${due.length} 项打卡全部完成`
    : '今天没有需要打卡的项目';

  els.habitPendingList.innerHTML = pending.map((h) => habitItemHTML(h, { showActions: false })).join('');
  els.habitEmpty.hidden = pending.length > 0;
  if (due.length === 0) {
    els.habitEmpty.querySelector('p').textContent = '还没有打卡项目，去添加一个吧';
    els.habitEmpty.querySelector('.empty-emoji').textContent = '🌱';
  } else {
    els.habitEmpty.querySelector('p').textContent = '今天的打卡全部完成';
    els.habitEmpty.querySelector('.empty-emoji').textContent = '🎉';
  }
}

function todoItemHTML(todo) {
  return `
    <li class="item ${todo.completed_date ? 'is-done' : ''}" data-todo-id="${todo.id}">
      <button class="check ${todo.completed_date ? 'is-on' : ''}" data-done-todo="${todo.id}"
              aria-pressed="${Boolean(todo.completed_date)}"
              aria-label="${todo.completed_date ? '标记为未完成' : '标记为已完成'}"
              title="${todo.completed_date ? '标记为未完成' : '标记为已完成'}">
        ${CHECK_SVG}
      </button>
      <div class="item-main">
        <p class="item-title">${esc(todo.title)}</p>
        <p class="item-meta">${typeBadge(todo.type)}${dueBadge(todo)}</p>
      </div>
      <div class="item-actions">
        <button class="icon-btn" data-edit-todo="${todo.id}" title="修改" aria-label="修改待办">${EDIT_SVG}</button>
        <button class="icon-btn danger" data-delete-todo="${todo.id}" title="删除" aria-label="删除待办">${TRASH_SVG}</button>
      </div>
    </li>`;
}

function renderTodosHome() {
  const filter = state.homeFilter;
  const relevant = state.todos.filter(
    (t) => (!t.completed_date || t.completed_date === state.today) && (filter === 'all' || t.type === filter),
  );
  const pending = relevant.filter((t) => !t.completed_date);
  const pendingAll = state.todos.filter((t) => !t.completed_date).length;

  els.todoPendingSub.textContent = pending.length
    ? `${pending.length} 项待完成${filter === 'all' ? '' : `（${filter === 'work' ? '工作' : '个人'}）`}${
        pendingAll !== pending.length ? ` · 全部未完成 ${pendingAll} 项` : ''
      }`
    : filter === 'all' || pendingAll === 0
      ? '没有待完成的待办'
      : '当前筛选下没有待办';

  els.todoPendingList.innerHTML = pending.map(todoItemHTML).join('');
  els.todoEmpty.hidden = pending.length > 0;
}

function heatHTML(habit) {
  const cells = [];
  const start = addDays(state.today, -(habit.last14.length - 1));
  habit.last14.forEach((on, i) => {
    const date = addDays(start, i);
    const isToday = date === state.today;
    cells.push(
      `<div class="heat-cell${on ? ' is-on' : ''}${isToday ? ' is-today' : ''}" title="${date}${on ? ' 已打卡' : ' 未打卡'}"></div>`,
    );
  });
  return `<div class="heat">${cells.join('')}</div>
    <div class="heat-legend"><span>14 天前</span><span>今天</span></div>`;
}

function renderHabitsAdmin() {
  els.habitAdminEmpty.hidden = state.habits.length > 0;
  els.habitGrid.innerHTML = state.habits
    .map((h) => {
      const checked = Boolean(h.checked_today);
      return `
      <article class="habit-card" data-habit-id="${h.id}">
        <header class="habit-card-head">
          <button class="habit-check check ${checked ? 'is-on' : ''}" data-check-habit="${h.id}"
                  aria-pressed="${checked}" aria-label="${checked ? '取消今日打卡' : '今日打卡'}">
            ${CHECK_SVG}
          </button>
          <div class="item-main">
            <h3 class="habit-card-title">${esc(h.name)}</h3>
            ${h.note ? `<p class="habit-card-note">${esc(h.note)}</p>` : ''}
          </div>
          <div class="item-actions">
            <button class="icon-btn" data-edit-habit="${h.id}" title="修改" aria-label="修改打卡">${EDIT_SVG}</button>
            <button class="icon-btn danger" data-delete-habit="${h.id}" title="删除" aria-label="删除打卡">${TRASH_SVG}</button>
          </div>
        </header>
        <div class="habit-card-stats">
          <span class="badge badge-soft">${formatDateCN(h.start_date)} 开始</span>
          <span class="badge badge-soft">累计 ${h.total_checkins} 次</span>
          ${checked ? '<span class="badge badge-streak">今日已打卡</span>' : ''}
        </div>
        ${heatHTML(h)}
        <footer class="habit-card-foot">
          <span class="streak">${h.streak}<small>天连续</small></span>
          <button class="btn ${checked ? 'btn-ghost' : 'btn-soft'} btn-sm" data-check-habit="${h.id}">
            ${checked ? '取消今日打卡' : '今日打卡'}
          </button>
        </footer>
      </article>`;
    })
    .join('');
}

function renderTodosAdmin() {
  const filter = state.adminFilter;
  const list = state.todos.filter((t) => filter === 'all' || t.type === filter);
  const visible = state.showDone ? list : list.filter((t) => !t.completed_date);

  els.todoAdminEmpty.hidden = visible.length > 0;
  els.todoAdminEmpty.querySelector('p').textContent =
    list.length && !state.showDone ? '这个筛选下没有未完成的待办' : '暂无待办事项';

  els.todoTable.innerHTML = visible
    .map(
      (t) => `
      <li class="item ${t.completed_date ? 'is-done' : ''}" data-todo-id="${t.id}">
        <button class="check ${t.completed_date ? 'is-on' : ''}" data-done-todo="${t.id}"
                aria-pressed="${Boolean(t.completed_date)}"
                aria-label="${t.completed_date ? '标记为未完成' : '标记为已完成'}">
          ${CHECK_SVG}
        </button>
        <div class="item-main">
          <p class="item-title">${esc(t.title)}</p>
          <p class="item-meta">
            ${typeBadge(t.type)}
            ${dueBadge(t)}
            ${t.completed_date ? `<span class="badge badge-soft">完成于 ${shortDate(t.completed_date)}</span>` : ''}
          </p>
        </div>
        <div class="item-actions">
          <button class="icon-btn" data-edit-todo="${t.id}" title="修改" aria-label="修改待办">${EDIT_SVG}</button>
          <button class="icon-btn danger" data-delete-todo="${t.id}" title="删除" aria-label="删除待办">${TRASH_SVG}</button>
        </div>
      </li>`,
    )
    .join('');
}

/* ---------------- routing ---------------- */

const ROUTES = ['today', 'habits', 'todos'];

function currentRoute() {
  const hash = location.hash.replace(/^#\/?/, '');
  return ROUTES.includes(hash) ? hash : 'today';
}

function navigate(route) {
  if (location.hash !== `#/${route}`) location.hash = `#/${route}`;
  applyRoute(route);
}

function applyRoute(route = currentRoute()) {
  for (const [name, view] of Object.entries(els.views)) view.hidden = name !== route;
  els.tabs.forEach((tab) => tab.classList.toggle('is-active', tab.dataset.go === route));
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => applyRoute());

/* ---------------- habit actions ---------------- */

async function toggleHabit(id) {
  const habit = state.habits.find((h) => h.id === id);
  if (!habit) return;
  const next = !habit.checked_today;
  habit.checked_today = next ? 1 : 0;
  habit.total_checkins = Math.max(0, habit.total_checkins + (next ? 1 : -1));
  habit.streak = next ? habit.streak + 1 : Math.max(0, habit.streak - 1);
  render();

  try {
    await api(`/habits/${id}/check`, { method: 'POST', body: { checked: next } });
    if (next) toast('打卡成功，继续保持 💪');
    refreshSoon();
  } catch (err) {
    showError(err);
    refresh().catch(showError);
  }
}

function openHabitDialog(habit) {
  els.habitForm.reset();
  clearFieldErrors(els.habitForm);
  els.habitDialogTitle.textContent = habit ? '修改打卡' : '新建打卡';
  els.habitForm.querySelector('input[name="id"]').value = habit ? habit.id : '';
  els.habitName.value = habit ? habit.name : '';
  els.habitNote.value = habit ? habit.note : '';
  els.habitStart.value = habit ? habit.start_date : state.today;
  els.habitDialog.showModal();
  requestAnimationFrame(() => els.habitName.focus());
}

async function submitHabit(event) {
  event.preventDefault();
  clearFieldErrors(els.habitForm);
  const id = els.habitForm.querySelector('input[name="id"]').value;
  const payload = {
    name: els.habitName.value,
    note: els.habitNote.value,
    start_date: els.habitStart.value,
  };
  if (!payload.name.trim()) return fieldError(els.habitName, 'name', '请填写打卡名称');
  if (!payload.start_date) return fieldError(els.habitStart, 'start_date', '请选择起始日期');

  try {
    if (id) {
      await api(`/habits/${id}`, { method: 'PUT', body: payload });
      toast('已保存修改');
    } else {
      await api('/habits', { method: 'POST', body: payload });
      toast('打卡项目已创建');
    }
    els.habitDialog.close();
    await refresh();
  } catch (err) {
    showError(err);
  }
}

/* ---------------- todo actions ---------------- */

async function toggleTodo(id) {
  const todo = state.todos.find((t) => t.id === id);
  if (!todo) return;
  const next = !todo.completed_date;
  todo.completed_date = next ? state.today : null;
  render();
  try {
    await api(`/todos/${id}/done`, { method: 'POST', body: { done: next } });
    if (next) toast('完成一项，干得漂亮 ✨');
    refreshSoon();
  } catch (err) {
    showError(err);
    refresh().catch(showError);
  }
}

function openTodoDialog(todo) {
  els.todoForm.reset();
  clearFieldErrors(els.todoForm);
  els.todoDialogTitle.textContent = todo ? '修改待办' : '新建待办';
  els.todoForm.querySelector('input[name="id"]').value = todo ? todo.id : '';
  els.todoTitle.value = todo ? todo.title : '';
  els.todoDue.value = todo ? todo.due_date || '' : '';
  const type = todo ? todo.type : 'personal';
  els.todoForm.querySelectorAll('input[name="type"]').forEach((r) => {
    r.checked = r.value === type;
  });
  els.todoDialog.showModal();
  requestAnimationFrame(() => els.todoTitle.focus());
}

async function submitTodo(event) {
  event.preventDefault();
  clearFieldErrors(els.todoForm);
  const id = els.todoForm.querySelector('input[name="id"]').value;
  const payload = {
    title: els.todoTitle.value,
    type: els.todoForm.querySelector('input[name="type"]:checked')?.value || 'personal',
    due_date: els.todoDue.value || null,
  };
  if (!payload.title.trim()) return fieldError(els.todoTitle, 'title', '请填写待办内容');

  try {
    if (id) {
      await api(`/todos/${id}`, { method: 'PUT', body: payload });
      toast('已保存修改');
    } else {
      await api('/todos', { method: 'POST', body: payload });
      toast('待办已添加');
    }
    els.todoDialog.close();
    await refresh();
  } catch (err) {
    showError(err);
  }
}

/* ---------------- confirm & delete ---------------- */

let confirmResolver = null;

function confirmDelete(title, text) {
  els.confirmTitle.textContent = title;
  els.confirmText.textContent = text;
  els.confirmDialog.showModal();
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

async function handleDelete(type, id) {
  const item =
    type === 'habit'
      ? state.habits.find((h) => h.id === id)
      : state.todos.find((t) => t.id === id);
  if (!item) return;

  const name = type === 'habit' ? item.name : item.title;
  const ok = await confirmDelete(
    type === 'habit' ? '删除这个打卡项目？' : '删除这条待办？',
    `「${name}」${type === 'habit' ? '的所有打卡记录也会一并删除，' : ''}操作无法撤销。`,
  );
  if (!ok) return;

  try {
    await api(`/${type === 'habit' ? 'habits' : 'todos'}/${id}`, { method: 'DELETE' });
    toast('已删除');
    await refresh();
  } catch (err) {
    showError(err);
  }
}

/* ---------------- form validation ---------------- */

function fieldError(input, field, message) {
  input.classList.add('is-invalid');
  input.focus();
  const el = input.closest('.field')?.querySelector(`[data-error="${field}"]`);
  if (el) {
    el.textContent = message;
    el.classList.add('is-visible');
  }
}

function clearFieldErrors(form) {
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  form.querySelectorAll('.field-error').forEach((el) => {
    el.textContent = '';
    el.classList.remove('is-visible');
  });
}

/* ---------------- global events ---------------- */

const MUTATING_ACTIONS = [
  'checkHabit',
  'doneTodo',
  'editHabit',
  'deleteHabit',
  'editTodo',
  'deleteTodo',
  'action',
];

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-check-habit], [data-done-todo], [data-edit-habit], [data-delete-habit], [data-edit-todo], [data-delete-todo], [data-action], [data-go], [data-close], [data-filter]');

  if (target && !canEdit() && MUTATING_ACTIONS.some((key) => target.dataset[key] !== undefined)) {
    toast('请先登录管理员账号', true);
    return;
  }

  if (target?.dataset.action === 'add-habit') return openHabitDialog(null);
  if (target?.dataset.action === 'add-todo') return openTodoDialog(null);
  if (target?.dataset.go) {
    event.preventDefault();
    return navigate(target.dataset.go);
  }

  if (target?.dataset.close !== undefined) {
    target.closest('dialog')?.close();
    return;
  }

  if (target?.dataset.checkHabit) return toggleHabit(Number(target.dataset.checkHabit));
  if (target?.dataset.doneTodo) return toggleTodo(Number(target.dataset.doneTodo));

  if (target?.dataset.editHabit) {
    const habit = state.habits.find((h) => h.id === Number(target.dataset.editHabit));
    if (habit) openHabitDialog(habit);
    return;
  }
  if (target?.dataset.editTodo) {
    const todo = state.todos.find((t) => t.id === Number(target.dataset.editTodo));
    if (todo) openTodoDialog(todo);
    return;
  }
  if (target?.dataset.deleteHabit) return handleDelete('habit', Number(target.dataset.deleteHabit));
  if (target?.dataset.deleteTodo) return handleDelete('todo', Number(target.dataset.deleteTodo));

  if (target?.dataset.filter) {
    const filter = target.dataset.filter;
    const group = target.closest('.chips');
    group.querySelectorAll('.chip').forEach((chip) => chip.classList.toggle('is-active', chip === target));
    if (group === els.todoHomeFilter) {
      state.homeFilter = filter;
      renderTodosHome();
    } else if (group === els.todoAdminFilter) {
      state.adminFilter = filter;
      renderTodosAdmin();
    }
  }
});

els.habitForm.addEventListener('submit', submitHabit);
els.todoForm.addEventListener('submit', submitTodo);
els.loginForm.addEventListener('submit', login);
els.logoutBtn.addEventListener('click', logout);
els.loginReveal.addEventListener('click', () => {
  const show = els.loginPassword.type === 'password';
  els.loginPassword.type = show ? 'text' : 'password';
  els.loginReveal.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
  els.loginReveal.title = show ? '隐藏密码' : '显示密码';
  els.loginPassword.focus();
});

els.showDone.addEventListener('change', () => {
  state.showDone = els.showDone.checked;
  renderTodosAdmin();
});

els.confirmOk.addEventListener('click', () => {
  els.confirmDialog.close();
  confirmResolver?.(true);
  confirmResolver = null;
});

els.confirmDialog.addEventListener('close', () => {
  if (confirmResolver) {
    confirmResolver(false);
    confirmResolver = null;
  }
});

const openDialogs = () =>
  [...document.querySelectorAll('dialog')].filter((d) => d.open && d.id !== 'confirm-dialog');
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'n' || event.metaKey || event.ctrlKey || event.altKey) return;
  if (openDialogs().length) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (!canEdit()) return toast('请先登录管理员账号', true);
  const route = currentRoute();
  if (route === 'habits') openHabitDialog(null);
  else if (route === 'todos') openTodoDialog(null);
});

/* ---------------- boot ---------------- */

applyRoute();
refresh().catch((err) => {
  showError(err);
  els.heroTitle.textContent = '加载失败';
  els.heroSub.textContent = '无法连接服务器，请稍后刷新页面重试。';
});

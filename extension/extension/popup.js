'use strict';
const $ = id => document.getElementById(id);
const icon = (name, size=18, weight=1.8) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${weight}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;

// Only non-data UI preferences persist locally (theme, active tab).
// Tasks, habits, and focus timer are authoritative on the backend.
const PREFS_KEY = 'progressTracker.popup.prefs.v2';
const DEFAULT_TIMER = {
  status: 'idle',
  spanSeconds: 25 * 60,
  leftSeconds: 25 * 60,
  endAt: null,
  sessionId: null,
  lastCompletedSessionId: null,
  version: 0,
};

let prefs = { night: false, list: 'tasks' };
try {
  const saved = JSON.parse(localStorage.getItem(PREFS_KEY));
  if (saved && typeof saved === 'object') {
    prefs = {
      night: Boolean(saved.night),
      list: saved.list === 'habits' ? 'habits' : 'tasks',
    };
  }
} catch {
  // Memory-only prefs fallback
}

function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
}

// Live backend state (never seeded with sample data)
let state = {
  authStatus: 'signed_out', // signed_out | connecting | connected | offline | expired | connection_error
  session: null,
  env: null,
  authMessage: '',
  isLoadingData: false,
  dataError: '',
  hasLoadedOnce: false,
  todayDate: '',
  dailyCompletionRate: 0,
  todayTasksTotal: 0,
  todayTasksCompleted: 0,
  todayHabitsTotal: 0,
  todayHabitsCompleted: 0,
  tasks: [],
  habits: [],
  sections: [],
  timer: { ...DEFAULT_TIMER },
  clockOffsetMs: 0,
  syncedAt: null,
};

let noticeTimeout;
let fetchInFlight = false;
let syncTimerId = null;
let countdownTimeoutId = null;
let timerSyncing = false;

function notify(msg) {
  clearTimeout(noticeTimeout);
  $('notice').textContent = msg;
  noticeTimeout = setTimeout(() => ($('notice').textContent = ''), 2800);
}

function recomputeTotals() {
  const tTotal = state.tasks.length;
  const tDone = state.tasks.filter(t => t.status === 'completed').length;
  const scheduledHabits = state.habits.filter(h => !h.archived && h.isScheduledToday !== false);
  const hTotal = scheduledHabits.length;
  const hDone = scheduledHabits.filter(h => h.streak?.isCompletedToday).length;
  const combinedTotal = tTotal + hTotal;
  const combinedDone = tDone + hDone;

  state.todayTasksTotal = tTotal;
  state.todayTasksCompleted = tDone;
  state.todayHabitsTotal = hTotal;
  state.todayHabitsCompleted = hDone;
  state.dailyCompletionRate =
    combinedTotal > 0 ? Math.min(100, Math.round((combinedDone / combinedTotal) * 100)) : 0;
}

function renderTotals() {
  const combinedTotal = state.todayTasksTotal + state.todayHabitsTotal;
  const combinedDone = state.todayTasksCompleted + state.todayHabitsCompleted;
  $('progress').max = combinedTotal || 1;
  $('progress').value = combinedDone;

  if (state.authStatus !== 'connected') {
    $('summary').textContent = state.authStatus === 'connecting' ? 'Connecting…' : 'Not synced';
  } else if (state.isLoadingData && !state.hasLoadedOnce) {
    $('summary').textContent = 'Loading…';
  } else if (combinedTotal === 0) {
    $('summary').textContent = 'No items today';
  } else {
    $('summary').textContent = `${combinedDone} of ${combinedTotal} done`;
  }

  $('tasks').innerHTML = `Tasks <span>${state.todayTasksCompleted}/${state.todayTasksTotal}</span>`;
  $('tasks').setAttribute('aria-pressed', String(prefs.list === 'tasks'));

  const hDoneAll = state.habits.filter(h => h.streak?.isCompletedToday).length;
  $('habits').innerHTML = `Habits <span>${hDoneAll}/${state.habits.length}</span>`;
  $('habits').setAttribute('aria-pressed', String(prefs.list === 'habits'));

  $('add').disabled = state.authStatus !== 'connected';
  $('refresh').hidden = state.authStatus !== 'connected';
  $('refresh').classList.toggle('spin', state.isLoadingData);
}

function renderTheme() {
  document.documentElement.dataset.theme = prefs.night ? 'night' : 'day';
  $('theme').innerHTML = icon(prefs.night ? 'Sun' : 'Moon');
  $('theme').title = prefs.night ? 'Use light mode' : 'Use dark mode';
  $('theme').setAttribute('aria-label', $('theme').title);
}

function renderAuthChrome() {
  const main = document.querySelector('main');
  const banner = $('auth-banner');
  const statusBtn = $('local');
  const dashLink = $('dashboard-link');

  const origin =
    state.session?.origin ||
    state.env?.origin ||
    window.PT_CONFIG.ENVS[window.PT_CONFIG.DEFAULT_ENV].origin;
  dashLink.href = `${origin}/dashboard`;
  statusBtn.dataset.status = state.authStatus;

  const setStatusLabel = (text) => {
    const s = document.createElement('span');
    s.className = 'status-text';
    s.textContent = text;
    statusBtn.replaceChildren(s);
  };

  if (state.authStatus === 'connected' && state.session?.user) {
    setStatusLabel(state.session.user.name || 'Connected');
    statusBtn.title = `Connected as ${state.session.user.email}`;
    if (state.dataError) {
      main.classList.add('has-banner');
      banner.hidden = false;
      banner.dataset.tone = 'error';
      banner.replaceChildren();
      const msg = document.createElement('span');
      msg.className = 'auth-msg';
      msg.textContent = state.dataError;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'auth-btn';
      retry.textContent = 'Retry';
      retry.onclick = () => syncToday(true);
      banner.append(msg, retry);
    } else {
      banner.hidden = true;
      main.classList.remove('has-banner');
    }
    return;
  }

  main.classList.add('has-banner');
  banner.hidden = false;
  banner.replaceChildren();

  const msg = document.createElement('span');
  msg.className = 'auth-msg';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'auth-btn';

  if (state.authStatus === 'connecting') {
    statusBtn.textContent = 'Connecting…';
    banner.dataset.tone = 'warn';
    msg.textContent = 'Approve in the opened browser window…';
    btn.textContent = 'Waiting';
    btn.disabled = true;
  } else if (state.authStatus === 'offline') {
    statusBtn.textContent = 'Offline';
    banner.dataset.tone = 'warn';
    msg.textContent = 'Offline · session saved';
    btn.textContent = 'Retry';
    btn.onclick = bootstrap;
  } else if (state.authStatus === 'expired') {
    statusBtn.textContent = 'Session expired';
    banner.dataset.tone = 'error';
    msg.textContent = 'Session expired. Reconnect to sync.';
    btn.textContent = 'Reconnect';
    btn.classList.add('accent');
    btn.onclick = startConnect;
  } else if (state.authStatus === 'connection_error') {
    statusBtn.textContent = 'Connection error';
    banner.dataset.tone = 'error';
    msg.textContent = state.authMessage || 'Cannot reach ProgressTracker';
    btn.textContent = 'Retry';
    btn.onclick = bootstrap;
  } else {
    statusBtn.textContent = 'Signed out';
    delete banner.dataset.tone;
    banner.hidden = true;
    main.classList.remove('has-banner');
    return;
  }

  banner.append(msg, btn);
}

function renderItems() {
  renderTotals();
  const isTask = prefs.list === 'tasks';
  const noun = isTask ? 'task' : 'habit';
  const box = $('items');
  box.setAttribute('aria-label', isTask ? 'Tasks' : 'Habits');
  $('add').setAttribute('aria-label', 'Add ' + noun);
  box.replaceChildren();

  // Signed-out / Expired / Unloaded non-connected states — ZERO sample data!
  if (state.authStatus !== 'connected') {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    if (state.authStatus === 'connecting') {
      empty.innerHTML = '<strong>Connecting to ProgressTracker…</strong><p>Complete sign-in and approval in the popup window.</p>';
    } else if (state.authStatus === 'expired') {
      empty.innerHTML = '<strong>Session expired</strong><p>Your session ended or was revoked from the website.</p><button type="button" class="cta">Reconnect</button>';
      empty.querySelector('button').onclick = startConnect;
    } else if (state.authStatus === 'offline') {
      empty.innerHTML = '<strong>You appear to be offline</strong><p>Your connection is saved. Retry once you are back online.</p><button type="button" class="link-btn">Retry</button>';
      empty.querySelector('button').onclick = bootstrap;
    } else if (state.authStatus === 'connection_error') {
      empty.innerHTML = '<strong>Could not reach server</strong><p></p><button type="button" class="link-btn">Retry</button>';
      empty.querySelector('p').textContent = state.authMessage || 'Check your connection and try again.';
      empty.querySelector('button').onclick = bootstrap;
    } else {
      empty.innerHTML = '<strong>Sync your ProgressTracker</strong><p>Connect securely to manage your real tasks, habits, and streaks from Chrome.</p><button type="button" class="cta">Connect ProgressTracker</button>';
      empty.querySelector('button').onclick = startConnect;
    }
    box.append(empty);
    return;
  }

  // Loading skeleton on initial fetch
  if (state.isLoadingData && !state.hasLoadedOnce) {
    const skel = document.createElement('div');
    skel.className = 'skeleton-list';
    skel.innerHTML = '<div class="skeleton-row"></div><div class="skeleton-row"></div><div class="skeleton-row"></div><div class="skeleton-row"></div>';
    box.append(skel);
    return;
  }

  const list = isTask ? state.tasks : state.habits;
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `<strong>No ${isTask ? 'tasks' : 'active habits'} for today</strong><p>Everything stays synced with your dashboard.</p><button type="button" class="link-btn">${icon('Plus', 15)}Add a ${noun}</button>`;
    empty.querySelector('button').onclick = () => openEdit(null);
    box.append(empty);
    return;
  }

  for (const item of list) {
    const row = document.createElement('div');
    row.className = isTask ? 'row' : 'row habit';

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'toggle';
    toggle.setAttribute('role', 'checkbox');

    const check = document.createElement('span');
    check.className = 'check';

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = item.title;

    toggle.title = item.title;
    toggle.append(check);
    if (!isTask) {
      const ico = document.createElement('span');
      ico.innerHTML = icon('Repeat2', 16);
      toggle.append(ico.firstChild);
    }
    toggle.append(name);

    const details = document.createElement('button');
    details.type = 'button';
    details.className = 'edit';
    details.setAttribute('aria-label', 'Edit ' + item.title);
    details.title = 'Edit ' + noun;

    if (isTask) {
      if (item.section) {
        const dot = document.createElement('i');
        dot.className = 'dot';
        dot.style.setProperty('--tone', item.section.color || '#99a2aa');
        const label = document.createElement('span');
        label.textContent = item.section.name;
        details.append(dot, label);
      } else {
        const label = document.createElement('span');
        label.textContent = item.priority ? item.priority[0].toUpperCase() + item.priority.slice(1) : 'General';
        details.append(label);
      }
    } else {
      const streak = item.streak?.currentStreak || 0;
      if (streak > 0) {
        const st = document.createElement('span');
        st.className = 'streak-tag';
        st.textContent = `${streak}d`;
        details.append(st);
      } else {
        const label = document.createElement('span');
        label.textContent = item.streak?.isCompletedToday ? 'Done' : (item.isScheduledToday === false ? 'Rest' : 'Due');
        details.append(label);
      }
    }
    details.insertAdjacentHTML('beforeend', icon('ChevronRight', 14));
    details.onclick = () => openEdit(item);

    const isDone = isTask ? item.status === 'completed' : Boolean(item.streak?.isCompletedToday);
    toggle.classList.toggle('done', isDone);
    toggle.setAttribute('aria-checked', String(isDone));
    check.innerHTML = isDone ? icon('Check', 13, 3) : '';

    toggle.onclick = () => (isTask ? handleToggleTask(item) : handleToggleHabit(item));

    row.append(toggle, details);
    box.append(row);
  }
}

async function handleToggleTask(task) {
  const prevStatus = task.status;
  const nextStatus = prevStatus === 'completed' ? 'pending' : 'completed';

  // Optimistic update
  task.status = nextStatus;
  recomputeTotals();
  renderItems();

  const res = await window.PT_API.toggleTask(task.id, nextStatus);
  if (!res.ok) {
    if (res.state === 'duplicate') return;
    // Rollback on failure
    task.status = prevStatus;
    recomputeTotals();
    renderItems();
    if (res.state === 'expired') {
      state.authStatus = 'expired';
      state.session = null;
      renderAuthChrome();
      renderItems();
    } else {
      notify(res.error || 'Could not update task.');
    }
    return;
  }

  Object.assign(task, res.data);
  recomputeTotals();
  renderItems();
  notify(nextStatus === 'completed' ? 'Task completed' : 'Task reopened');
}

async function handleToggleHabit(habit) {
  const prevCompleted = Boolean(habit.streak?.isCompletedToday);
  const prevStreak = habit.streak?.currentStreak || 0;
  const nextCompleted = !prevCompleted;

  // Optimistic update
  habit.streak = {
    ...habit.streak,
    isCompletedToday: nextCompleted,
    currentStreak: nextCompleted ? prevStreak + 1 : Math.max(0, prevStreak - 1),
  };
  recomputeTotals();
  renderItems();

  const res = await window.PT_API.toggleHabitLog(habit.id, state.todayDate || undefined);
  if (!res.ok) {
    if (res.state === 'duplicate') return;
    // Rollback
    habit.streak = { ...habit.streak, isCompletedToday: prevCompleted, currentStreak: prevStreak };
    recomputeTotals();
    renderItems();
    if (res.state === 'expired') {
      state.authStatus = 'expired';
      state.session = null;
      renderAuthChrome();
      renderItems();
    } else {
      notify(res.error || 'Could not update habit.');
    }
    return;
  }

  if (res.data?.habit) {
    const isScheduledToday = habit.isScheduledToday;
    Object.assign(habit, res.data.habit, { isScheduledToday });
  }
  recomputeTotals();
  renderItems();
  notify(res.data?.completed ? 'Habit checked in' : 'Check-in undone');
}

function renderAll() {
  $('date').textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  renderTheme();
  renderAuthChrome();
  renderItems();
  paintTimer();
}

async function syncToday(force = false) {
  if (fetchInFlight && !force) return;
  if (state.authStatus !== 'connected') return;

  fetchInFlight = true;
  state.isLoadingData = true;
  state.dataError = '';
  renderTotals();
  if (!state.hasLoadedOnce) renderItems();

  const res = await window.PT_API.getToday();
  fetchInFlight = false;
  state.isLoadingData = false;

  if (!res.ok) {
    if (res.state === 'expired') {
      state.authStatus = 'expired';
      state.session = null;
      state.hasLoadedOnce = false;
      renderAll();
      return;
    }
    if (res.state === 'offline') {
      state.authStatus = 'offline';
      state.authMessage = res.error;
      renderAll();
      return;
    }
    state.dataError = res.error || 'Could not sync with server.';
    renderAuthChrome();
    renderItems();
    return;
  }

  const d = res.data;
  state.todayDate = d.todayDate;
  state.tasks = Array.isArray(d.tasks) ? d.tasks : [];
  state.habits = Array.isArray(d.habits) ? d.habits : [];
  state.sections = Array.isArray(d.sections) ? d.sections : [];
  state.dailyCompletionRate = d.dailyCompletionRate;
  state.todayTasksTotal = d.todayTasksTotal;
  state.todayTasksCompleted = d.todayTasksCompleted;
  state.todayHabitsTotal = d.todayHabitsTotal;
  state.todayHabitsCompleted = d.todayHabitsCompleted;
  state.syncedAt = d.syncedAt;
  state.hasLoadedOnce = true;
  state.dataError = '';
  if (d.focusTimer) {
    applyAuthoritativeTimer(d.focusTimer, d.serverNow);
  }
  renderAuthChrome();
  renderItems();
}

async function bootstrap() {
  state.env = await window.PT_AUTH.getEnvConfig();
  const cachedTimer = await window.PT_AUTH.getTimerCache();
  if (cachedTimer) {
    applyAuthoritativeTimer(cachedTimer, undefined, false);
  }
  const res = await window.PT_AUTH.verifySession();
  state.authStatus = res.state;
  state.session = res.session || null;
  state.authMessage = res.message || '';
  renderAuthChrome();
  renderItems();
  if (res.ok) {
    await syncToday(true);
    startSyncLoop();
  } else {
    stopSyncLoop();
    if (res.state === 'signed_out' || res.state === 'expired') {
      resetLocalTimerView();
    }
  }
}

function startSyncLoop() {
  stopSyncLoop();
  syncTimerId = setInterval(() => {
    if (document.visibilityState === 'visible' && state.authStatus === 'connected') {
      syncToday(false);
    }
  }, window.PT_CONFIG.SYNC_INTERVAL_MS);
}

function stopSyncLoop() {
  if (syncTimerId) {
    clearInterval(syncTimerId);
    syncTimerId = null;
  }
}

async function startConnect() {
  if (state.authStatus === 'connecting') return;
  state.authStatus = 'connecting';
  state.authMessage = '';
  renderAll();

  const res = await window.PT_AUTH.connect();
  state.authStatus = res.state;
  state.session = res.session || null;
  state.authMessage = res.message || '';
  renderAll();

  if (res.ok) {
    // Clean previous account state cleanly on connect / account switch
    state.tasks = [];
    state.habits = [];
    state.sections = [];
    state.hasLoadedOnce = false;
    state.dataError = '';
    resetLocalTimerView();
    notify('Connected to ProgressTracker');
    if ($('sheet').open) closeSheet();
    await syncToday(true);
    startSyncLoop();
  } else if (res.message) {
    notify(res.message);
  }
}

async function handleDisconnect() {
  stopSyncLoop();
  stopCountdownLoop();
  await window.PT_AUTH.disconnect();
  state.authStatus = 'signed_out';
  state.session = null;
  state.tasks = [];
  state.habits = [];
  state.sections = [];
  state.hasLoadedOnce = false;
  state.dataError = '';
  resetLocalTimerView();
  recomputeTotals();
  closeSheet();
  renderAll();
  notify('Disconnected');
}

function choose(name) {
  prefs.list = name;
  savePrefs();
  renderItems();
  $('items').scrollTop = 0;
}

function openSheet(heading, html, primary, onSubmit, secondary) {
  $('heading').textContent = heading;
  $('fields').innerHTML = html;
  $('actions').innerHTML = '<button type="submit" class="solid"></button>';
  $('actions').lastElementChild.textContent = primary;
  if (secondary) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'danger';
    button.textContent = secondary.label;
    button.onclick = secondary.run;
    $('actions').prepend(button);
  }
  $('editor').onsubmit = e => {
    e.preventDefault();
    onSubmit();
  };
  if (!$('sheet').open) $('sheet').showModal();
  ($('fields').querySelector('input,select') || $('close')).focus();
}

function closeSheet() { $('sheet').close(); }

function openEdit(item) {
  if (state.authStatus !== 'connected') {
    startConnect();
    return;
  }

  const isTask = prefs.list === 'tasks';
  const noun = isTask ? 'task' : 'habit';

  const sectionOptions = [
    '<option value="">No section (General)</option>',
    ...state.sections.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`),
  ].join('');

  const extraFields = isTask
    ? `<label>Priority<select id="priority">
         <option value="low">Low</option>
         <option value="medium">Medium</option>
         <option value="high">High</option>
         <option value="urgent">Urgent</option>
       </select></label>`
    : `<label>Schedule<select id="frequency">
         <option value="daily">Every day</option>
         <option value="weekly">Weekdays (Mon–Fri)</option>
       </select></label>`;

  openSheet(
    (item ? 'Edit ' : 'Add ') + noun,
    `<label>${isTask ? 'Task' : 'Habit'} name<input required maxlength="100" autocomplete="off" id="name" placeholder="${isTask ? 'What needs doing?' : 'What will you repeat?'}"></label>
     <label>Section<select id="section">${sectionOptions}</select></label>
     ${extraFields}`,
    item ? 'Save changes' : 'Add ' + noun,
    async () => {
      const title = $('name').value.trim();
      if (!title) {
        $('name').setCustomValidity('Enter a name.');
        $('name').reportValidity();
        return;
      }

      const sectionId = $('section').value || null;
      const submitBtn = $('actions').querySelector('button[type="submit"]');
      submitBtn.disabled = true;

      let res;
      if (isTask) {
        const priority = $('priority').value;
        res = item
          ? await window.PT_API.updateTask(item.id, { title, sectionId, priority })
          : await window.PT_API.createTask({ title, sectionId, priority });
      } else {
        const frequency = $('frequency').value;
        const targetDays = frequency === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
        res = item
          ? await window.PT_API.updateHabit(item.id, { title, sectionId, frequency, targetDays })
          : await window.PT_API.createHabit({ title, sectionId, frequency, targetDays });
      }

      submitBtn.disabled = false;
      if (!res.ok) {
        if (res.state === 'expired') {
          closeSheet();
          state.authStatus = 'expired';
          state.session = null;
          renderAll();
        } else {
          notify(res.error || 'Could not save changes.');
        }
        return;
      }

      closeSheet();
      await syncToday(true);
      notify(item ? 'Saved' : `Added ${noun}`);
    },
    item
      ? {
          label: 'Delete',
          run: () => {
            openSheet(
              `Delete ${noun}?`,
              '<p id="item-title"></p>',
              'Delete',
              async () => {
                const res = isTask
                  ? await window.PT_API.deleteTask(item.id)
                  : await window.PT_API.deleteHabit(item.id);
                if (!res.ok) {
                  notify(res.error || `Could not delete ${noun}.`);
                  return;
                }
                closeSheet();
                await syncToday(true);
                notify(`Deleted ${noun}`);
              },
              { label: 'Cancel', run: () => openEdit(item) }
            );
            $('item-title').textContent = item.title;
          },
        }
      : null
  );

  $('name').value = item?.title || '';
  $('name').oninput = () => $('name').setCustomValidity('');
  $('section').value = item?.sectionId || '';
  if (isTask) $('priority').value = item?.priority || 'medium';
  else $('frequency').value = item?.frequency || 'daily';
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function settings() {
  const env = await window.PT_AUTH.getEnvConfig();
  const isConnected = state.authStatus === 'connected' && state.session?.user;
  const userInitials = isConnected
    ? (state.session.user.name || state.session.user.email || 'U').slice(0, 2).toUpperCase()
    : '';

  const envOptions = Object.values(window.PT_CONFIG.ENVS)
    .map(e => `<option value="${e.id}" ${e.id === env.id ? 'selected' : ''}>${e.label} (${e.origin})</option>`)
    .join('');

  const accountHtml = isConnected
    ? `<div class="account-box">
         <span class="account-avatar">${escapeHtml(userInitials)}</span>
         <div class="account-meta">
           <strong id="acc-name"></strong>
           <small id="acc-email"></small>
         </div>
       </div>
       <p>Connected securely using revocable PKCE tokens. Signing out on the website also revokes this extension.</p>`
    : `<p>Sign in through the ProgressTracker website to connect your account. No passwords or website cookies are stored here.</p>`;

  openSheet(
    'ProgressTracker',
    `${accountHtml}
     <label>Server environment<select id="env-select">${envOptions}</select></label>`,
    isConnected ? 'Done' : 'Connect ProgressTracker',
    async () => {
      if (isConnected) closeSheet();
      else await startConnect();
    },
    isConnected ? { label: 'Disconnect', run: handleDisconnect } : null
  );

  if (isConnected) {
    $('acc-name').textContent = state.session.user.name || 'Account';
    $('acc-email').textContent = state.session.user.email || '';
  }

  $('env-select').onchange = async e => {
    const nextEnv = await window.PT_AUTH.setEnvConfig(e.target.value);
    state.env = nextEnv;
    if (isConnected) {
      await handleDisconnect();
    } else {
      renderAuthChrome();
    }
    notify(`Server set to ${nextEnv.label}`);
  };
}

// Authoritative synchronized FocusTimer (backed by server + MV3 service worker alarms)
function normalizeTimer(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TIMER };
  const spanSeconds =
    typeof raw.spanSeconds === 'number' && raw.spanSeconds >= 60 && raw.spanSeconds <= 10800
      ? raw.spanSeconds
      : DEFAULT_TIMER.spanSeconds;
  const leftSeconds =
    typeof raw.leftSeconds === 'number' && raw.leftSeconds >= 0 && raw.leftSeconds <= 10800
      ? raw.leftSeconds
      : spanSeconds;
  const endAt = typeof raw.endAt === 'number' ? raw.endAt : null;
  const status =
    raw.status === 'running' && endAt !== null
      ? 'running'
      : raw.status === 'paused'
      ? 'paused'
      : 'idle';
  return {
    status,
    spanSeconds,
    leftSeconds,
    endAt: status === 'running' ? endAt : null,
    sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : null,
    lastCompletedSessionId:
      typeof raw.lastCompletedSessionId === 'string' ? raw.lastCompletedSessionId : null,
    version: typeof raw.version === 'number' ? raw.version : 0,
  };
}

function timerRemaining() {
  const t = state.timer;
  if (t.status !== 'running' || t.endAt === null) return Math.max(0, t.leftSeconds);
  const serverNow = Date.now() + state.clockOffsetMs;
  return Math.max(0, Math.ceil((t.endAt - serverNow) / 1000));
}

function stopCountdownLoop() {
  if (countdownTimeoutId !== null) {
    clearTimeout(countdownTimeoutId);
    countdownTimeoutId = null;
  }
}

function scheduleCountdownLoop() {
  stopCountdownLoop();
  if (state.timer.status !== 'running' || state.timer.endAt === null) return;
  const serverNow = Date.now() + state.clockOffsetMs;
  const remainingMs = state.timer.endAt - serverNow;
  if (remainingMs <= 0) {
    handleTimerComplete();
    return;
  }
  const msToNext = remainingMs % 1000;
  const delay = msToNext > 0 ? Math.min(1000, msToNext + 15) : 1000;
  countdownTimeoutId = setTimeout(() => {
    paintTimer();
    scheduleCountdownLoop();
  }, delay);
}

function resetLocalTimerView() {
  stopCountdownLoop();
  state.timer = { ...DEFAULT_TIMER };
  state.clockOffsetMs = 0;
  paintTimer();
}

function applyAuthoritativeTimer(rawTimer, serverNow, cacheToSw = true) {
  const normalized = normalizeTimer(rawTimer);
  if (typeof serverNow === 'number' && Number.isFinite(serverNow)) {
    state.clockOffsetMs = serverNow - Date.now();
  }
  state.timer = normalized;
  paintTimer();
  scheduleCountdownLoop();
  if (cacheToSw && state.authStatus === 'connected') {
    window.PT_AUTH.saveTimerCache(normalized).catch(() => {});
  }
}

function paintTimer() {
  const t = state.timer;
  const left = timerRemaining();
  const running = t.status === 'running' && t.endAt !== null;
  const paused = t.status === 'paused';
  const mode = running ? 'Pause' : paused ? 'Resume' : 'Start';
  const connected = state.authStatus === 'connected';

  if ($('play').dataset.mode !== mode) {
    $('play').dataset.mode = mode;
    $('play').innerHTML = icon(running ? 'Pause' : 'Play', 13, 2) + mode;
  }
  $('timer-label').innerHTML = (paused ? 'Paused' : 'Focus timer') + icon('ChevronDown', 13);
  $('digits').textContent = [Math.floor(left / 60), left % 60]
    .map(x => String(x).padStart(2, '0'))
    .join(':');
  const fraction = t.spanSeconds > 0 ? left / t.spanSeconds : 1;
  $('arc').setAttribute('stroke-dashoffset', String(Math.max(0, Math.min(100, 100 - 100 * fraction))));
  $('play').disabled = !connected || timerSyncing;
  $('reset').disabled = !connected || timerSyncing;
  $('duration').disabled = !connected || timerSyncing;
}

async function runTimerAction(payload, optimisticTimer) {
  if (state.authStatus !== 'connected') {
    notify('Connect your account to sync Focus timer.');
    return;
  }
  if (timerSyncing) return;
  timerSyncing = true;
  const previous = { ...state.timer };

  if (optimisticTimer) {
    state.timer = optimisticTimer;
    paintTimer();
    scheduleCountdownLoop();
  }

  const res = await window.PT_API.focusTimerAction(payload);
  timerSyncing = false;

  if (!res.ok) {
    if (res.state === 'duplicate') {
      paintTimer();
      return;
    }
    state.timer = previous;
    paintTimer();
    scheduleCountdownLoop();
    if (res.state === 'expired') {
      state.authStatus = 'expired';
      state.session = null;
      resetLocalTimerView();
      renderAll();
    } else {
      notify(res.error || 'Could not sync timer.');
    }
    return;
  }

  applyAuthoritativeTimer(res.data.timer, res.data.serverNow, true);
  if (res.data.conflict) {
    notify('Timer synced with another device.');
  }
}

async function handleTimerComplete() {
  stopCountdownLoop();
  const sid = state.timer.sessionId;
  if (!sid || state.authStatus !== 'connected') {
    paintTimer();
    return;
  }

  const res = await window.PT_API.focusTimerAction({ action: 'complete', sessionId: sid });
  if (!res.ok) {
    if (res.state === 'duplicate') return;
    if (res.state === 'expired') {
      state.authStatus = 'expired';
      state.session = null;
      resetLocalTimerView();
      renderAll();
    } else {
      notify(res.error || 'Could not log focus session.');
    }
    return;
  }

  applyAuthoritativeTimer(res.data.timer, res.data.serverNow, true);
  if (res.data.logged && res.data.durationMinutes) {
    notify(`Logged ${res.data.durationMinutes}m focus session`);
  }
}

$('duration').onclick = () => {
  if (state.authStatus !== 'connected') {
    notify('Connect your account to sync Focus timer.');
    return;
  }
  openSheet(
    'Focus duration',
    `<div class="line">${[15, 25, 45, 50].map(m => `<button class="preset" type="button" data-min="${m}">${m}m</button>`).join('')}</div>
     <label>Minutes<input id="minutes" type="number" step="1" required min="1" max="180"></label>
     <p>Saving resets the timer and leaves it paused across web and extension.</p>`,
    'Set duration',
    async () => {
      const mins = Math.max(1, Math.min(180, Math.round(Number($('minutes').value) || 25)));
      const nextSpan = mins * 60;
      closeSheet();
      await runTimerAction(
        { action: 'set_duration', minutes: mins, expectedVersion: state.timer.version },
        { ...state.timer, status: 'idle', spanSeconds: nextSpan, leftSeconds: nextSpan, endAt: null, sessionId: null }
      );
    }
  );
  const input = $('minutes');
  const buttons = document.querySelectorAll('.preset');
  input.value = Math.max(1, Math.round(state.timer.spanSeconds / 60));
  input.oninput = () => buttons.forEach(b => b.setAttribute('aria-pressed', String(input.value === b.dataset.min)));
  buttons.forEach(b => (b.onclick = () => { input.value = b.dataset.min; input.oninput(); }));
  input.oninput();
};

$('play').onclick = async () => {
  const t = state.timer;
  if (t.status === 'running') {
    const rem = timerRemaining();
    await runTimerAction(
      { action: 'pause', expectedVersion: t.version },
      { ...t, status: 'paused', leftSeconds: rem, endAt: null }
    );
  } else {
    const baseLeft = t.leftSeconds > 0 ? t.leftSeconds : t.spanSeconds;
    const action = t.status === 'paused' && t.sessionId ? 'resume' : 'start';
    const localSessionId =
      action === 'resume' && t.sessionId
        ? t.sessionId
        : `focus-${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
    await runTimerAction(
      {
        action,
        expectedVersion: t.version,
        ...(action === 'start' ? { sessionId: localSessionId } : {}),
      },
      {
        ...t,
        status: 'running',
        leftSeconds: baseLeft,
        endAt: Date.now() + state.clockOffsetMs + baseLeft * 1000,
        sessionId: localSessionId,
      }
    );
  }
};

$('reset').onclick = async () => {
  const t = state.timer;
  await runTimerAction(
    { action: 'reset', expectedVersion: t.version },
    { ...t, status: 'idle', leftSeconds: t.spanSeconds, endAt: null, sessionId: null }
  );
};

$('refresh').onclick = () => syncToday(true);
$('close').onclick = closeSheet;
$('theme').onclick = () => { prefs.night = !prefs.night; savePrefs(); renderTheme(); };
$('options').onclick = $('local').onclick = settings;
$('tasks').onclick = () => choose('tasks');
$('habits').onclick = () => choose('habits');
$('add').onclick = () => openEdit(null);

$('refresh').innerHTML = icon('RotateCcw', 16);
$('options').innerHTML = icon('SlidersHorizontal');
$('close').innerHTML = icon('X');
$('timer-icon').innerHTML = icon('Timer', 17);
$('reset').innerHTML = icon('RotateCcw', 16);
$('add').innerHTML = icon('Plus', 16, 2.3) + 'Add';
document.querySelector('footer a').insertAdjacentHTML('beforeend', icon('ArrowUpRight', 16, 2));

window.addEventListener('online', () => {
  if (state.authStatus === 'offline') bootstrap();
  else if (state.authStatus === 'connected') syncToday(false);
});
window.addEventListener('focus', () => {
  if (state.authStatus === 'connected') syncToday(false);
});
window.addEventListener('pagehide', () => {
  stopSyncLoop();
  stopCountdownLoop();
});

renderAll();
bootstrap();

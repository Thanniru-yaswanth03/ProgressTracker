'use strict';

/**
 * ProgressTracker Chrome Extension MV3 Service Worker (Phase 3).
 *
 * Responsibilities:
 * - Schedule exact background completion alarms via chrome.alarms (ZERO setInterval!)
 * - Update toolbar badge text/color for active & paused focus sessions
 * - Complete elapsed sessions authoritatively against /api/extension/focus-timer
 * - Recover cleanly after service worker suspension, browser restart, or system sleep
 * - Queue pending completions if offline when timer ends and flush idempotently on wake
 * - Respect chrome.notifications permission level before showing completion alerts
 * - Clear badge and all alarms immediately upon logout / session removal
 */

const SESSION_KEY = 'pt.ext.session.v1';
const TIMER_KEY = 'pt.ext.timer.v1';
const PENDING_COMPLETE_KEY = 'pt.ext.pending_completion.v1';
const ALARM_COMPLETE = 'pt-focus-complete';
const ALARM_BADGE = 'pt-focus-badge';
const DEFAULT_ORIGIN = 'https://progress-tracker-three-pied.vercel.app';

let refreshPromise = null;

async function getStorage(keys) {
  return chrome.storage.local.get(keys);
}

async function setStorage(obj) {
  return chrome.storage.local.set(obj);
}

async function removeStorage(keys) {
  return chrome.storage.local.remove(keys);
}

async function clearAllAlarmsAndBadge() {
  try {
    await Promise.all([
      chrome.alarms.clear(ALARM_COMPLETE),
      chrome.alarms.clear(ALARM_BADGE),
      chrome.action.setBadgeText({ text: '' }),
    ]);
  } catch {
    // Ignore transient Chrome API errors during teardown
  }
}

function formatBadgeText(leftSeconds) {
  if (leftSeconds <= 0) return '';
  if (leftSeconds < 60) return '<1m';
  const mins = Math.ceil(leftSeconds / 60);
  return mins > 99 ? '99+' : `${mins}m`;
}

async function setBadge(text, color) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    if (typeof chrome.action.setBadgeTextColor === 'function') {
      await chrome.action.setBadgeTextColor({ color: '#ffffff' });
    }
    await chrome.action.setBadgeText({ text });
  } catch {
    // Ignore badge errors
  }
}

async function syncBadgeAndAlarms(timer) {
  if (!timer || typeof timer !== 'object') {
    await clearAllAlarmsAndBadge();
    return;
  }

  if (timer.status === 'running' && typeof timer.endAt === 'number') {
    const remainingMs = timer.endAt - Date.now();
    const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

    if (remainingMs <= 0) {
      await handleTimerElapsed(timer);
      return;
    }

    await setBadge(formatBadgeText(remainingSec), '#ea580c');
    await chrome.alarms.create(ALARM_COMPLETE, { when: timer.endAt });

    // Only tick badge every 1 minute while running; cleared immediately on pause/idle/logout
    if (remainingSec > 60) {
      await chrome.alarms.create(ALARM_BADGE, {
        delayInMinutes: 1,
        periodInMinutes: 1,
      });
    } else {
      await chrome.alarms.clear(ALARM_BADGE);
    }
    return;
  }

  await chrome.alarms.clear(ALARM_COMPLETE);
  await chrome.alarms.clear(ALARM_BADGE);

  if (timer.status === 'paused' && timer.leftSeconds > 0) {
    await setBadge('||', '#475569');
  } else {
    await chrome.action.setBadgeText({ text: '' });
  }
}

function showCompletionNotification(durationMinutes, loggedOffline = false) {
  if (!chrome.notifications || typeof chrome.notifications.getPermissionLevel !== 'function') {
    return;
  }
  chrome.notifications.getPermissionLevel((level) => {
    if (level !== 'granted') return;
    const message = loggedOffline
      ? `${durationMinutes}m session finished. It will sync once you are back online.`
      : `${durationMinutes}m logged to your ProgressTracker activity.`;

    chrome.notifications.create(`pt-focus-done-${Date.now()}`, {
      type: 'basic',
      iconUrl: 'assets/icon-128.png',
      title: 'Focus session complete',
      message,
      priority: 1,
    });
  });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

async function refreshSessionInSW(session) {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const origin = session.origin || DEFAULT_ORIGIN;
    const extensionId = session.extensionId || chrome.runtime.id;
    try {
      const res = await fetchWithTimeout(`${origin}/api/extension/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'refresh_token',
          refresh_token: session.refreshToken,
          extension_id: extensionId,
        }),
      });

      if (res.status >= 500 || res.status === 429) {
        return { ok: false, transient: true, session };
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data) {
        await removeStorage([SESSION_KEY, TIMER_KEY, PENDING_COMPLETE_KEY]);
        await clearAllAlarmsAndBadge();
        return { ok: false, transient: false, session: null };
      }

      const nextSession = { ...json.data, origin, extensionId };
      await setStorage({ [SESSION_KEY]: nextSession });
      return { ok: true, session: nextSession };
    } catch {
      return { ok: false, transient: true, session };
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

async function authedFetch(path, options = {}, retried = false) {
  const data = await getStorage(SESSION_KEY);
  const session = data[SESSION_KEY];
  if (!session || !session.accessToken) {
    return { ok: false, reason: 'signed_out' };
  }

  const origin = session.origin || DEFAULT_ORIGIN;
  try {
    const res = await fetchWithTimeout(`${origin}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });

    if (res.status === 401) {
      const json = await res.json().catch(() => ({}));
      if (json.code === 'token_expired' && !retried) {
        const refreshed = await refreshSessionInSW(session);
        if (!refreshed.ok) {
          return { ok: false, reason: refreshed.transient ? 'offline' : 'expired' };
        }
        return authedFetch(path, options, true);
      }
      await removeStorage([SESSION_KEY, TIMER_KEY, PENDING_COMPLETE_KEY]);
      await clearAllAlarmsAndBadge();
      return { ok: false, reason: 'expired' };
    }

    if (res.status >= 500 || res.status === 429) {
      return { ok: false, reason: 'transient' };
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, reason: 'error', status: res.status };
    }

    return { ok: true, data: json.data };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

async function handleTimerElapsed(timer) {
  await clearAllAlarmsAndBadge();
  if (!timer?.sessionId) return;

  const spanSeconds = timer.spanSeconds || 1500;
  const durationMinutes = Math.max(1, Math.round(spanSeconds / 60));

  const res = await authedFetch('/api/extension/focus-timer', {
    method: 'POST',
    body: JSON.stringify({ action: 'complete', sessionId: timer.sessionId }),
  });

  if (res.ok && res.data?.timer) {
    await setStorage({ [TIMER_KEY]: res.data.timer });
    await removeStorage(PENDING_COMPLETE_KEY);
    // Only notify when this completion actually logged the session (avoid duplicate alert if web finished first)
    if (res.data.logged) {
      showCompletionNotification(res.data.durationMinutes || durationMinutes, false);
    }
    return;
  }

  if (res.reason === 'signed_out' || res.reason === 'expired') {
    await clearAllAlarmsAndBadge();
    return;
  }

  // Offline / transient server issue: queue completion for idempotent retry on wake/reconnect
  await setStorage({
    [PENDING_COMPLETE_KEY]: {
      sessionId: timer.sessionId,
      spanSeconds,
      endAt: timer.endAt || Date.now(),
    },
    [TIMER_KEY]: {
      ...timer,
      status: 'idle',
      leftSeconds: spanSeconds,
      endAt: null,
      sessionId: null,
    },
  });
  showCompletionNotification(durationMinutes, true);
}

async function flushPendingCompletion() {
  const data = await getStorage(PENDING_COMPLETE_KEY);
  const pending = data[PENDING_COMPLETE_KEY];
  if (!pending?.sessionId) return;

  const res = await authedFetch('/api/extension/focus-timer', {
    method: 'POST',
    body: JSON.stringify({ action: 'complete', sessionId: pending.sessionId }),
  });

  if (res.ok && res.data?.timer) {
    await removeStorage(PENDING_COMPLETE_KEY);
    await setStorage({ [TIMER_KEY]: res.data.timer });
  } else if (res.reason === 'expired' || res.reason === 'signed_out') {
    await removeStorage(PENDING_COMPLETE_KEY);
  }
}

async function recoverState() {
  const data = await getStorage([SESSION_KEY, TIMER_KEY]);
  const session = data[SESSION_KEY];

  if (!session || !session.accessToken) {
    await removeStorage([TIMER_KEY, PENDING_COMPLETE_KEY]);
    await clearAllAlarmsAndBadge();
    return;
  }

  // Flush any completion that fired while offline
  await flushPendingCompletion();

  // Pull authoritative state from server on startup / wake
  const res = await authedFetch('/api/extension/focus-timer', { method: 'GET' });
  if (res.ok && res.data?.timer) {
    await setStorage({ [TIMER_KEY]: res.data.timer });
    await syncBadgeAndAlarms(res.data.timer);
    return;
  }

  if (res.reason === 'expired' || res.reason === 'signed_out') {
    await clearAllAlarmsAndBadge();
    return;
  }

  // Offline / transient outage: recover from cached snapshot
  await syncBadgeAndAlarms(data[TIMER_KEY] || null);
}

// Chrome lifecycle events
chrome.runtime.onInstalled.addListener(() => {
  recoverState();
});

chrome.runtime.onStartup.addListener(() => {
  recoverState();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  const data = await getStorage([SESSION_KEY, TIMER_KEY]);
  if (!data[SESSION_KEY]) {
    await clearAllAlarmsAndBadge();
    return;
  }

  const timer = data[TIMER_KEY];
  if (alarm.name === ALARM_COMPLETE) {
    if (timer?.status === 'running' && timer.sessionId) {
      if (typeof timer.endAt === 'number' && timer.endAt > Date.now() + 1500) {
        await syncBadgeAndAlarms(timer);
      } else {
        await handleTimerElapsed(timer);
      }
    } else {
      await syncBadgeAndAlarms(timer);
    }
    return;
  }

  if (alarm.name === ALARM_BADGE) {
    if (timer?.status === 'running' && typeof timer.endAt === 'number') {
      const remainingMs = timer.endAt - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      if (remainingSec <= 0) {
        await handleTimerElapsed(timer);
      } else {
        await setBadge(formatBadgeText(remainingSec), '#ea580c');
      }
    } else {
      await chrome.alarms.clear(ALARM_BADGE);
    }
  }
});

// React immediately when popup or auth client updates/clears storage
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;

  if (changes[SESSION_KEY] && !changes[SESSION_KEY].newValue) {
    removeStorage([TIMER_KEY, PENDING_COMPLETE_KEY]);
    clearAllAlarmsAndBadge();
    return;
  }

  if (changes[TIMER_KEY]) {
    syncBadgeAndAlarms(changes[TIMER_KEY].newValue || null);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'PT_TIMER_SYNC_ALARM') {
    syncBadgeAndAlarms(msg.timer || null).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'PT_TIMER_CLEAR') {
    removeStorage([TIMER_KEY, PENDING_COMPLETE_KEY])
      .then(() => clearAllAlarmsAndBadge())
      .then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'PT_TIMER_RECOVER') {
    recoverState().then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});

if (chrome.notifications && chrome.notifications.onClicked) {
  chrome.notifications.onClicked.addListener(async () => {
    const data = await getStorage(SESSION_KEY);
    const origin = data[SESSION_KEY]?.origin || DEFAULT_ORIGIN;
    if (chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: `${origin}/dashboard` });
    }
  });
}

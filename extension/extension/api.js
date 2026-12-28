'use strict';

/**
 * Authenticated API client for ProgressTracker Chrome Extension (Phase 2).
 * Handles automatic Bearer auth, single-flight token refresh on expiry,
 * timeouts, transient error preservation, and deduplication of concurrent writes.
 */
window.PT_API = (() => {
  const inFlightKeys = new Set();

  async function request(path, options = {}, retried = false) {
    const session = await window.PT_AUTH.getSession();
    if (!session) {
      return { ok: false, state: 'signed_out', error: 'Not signed in.' };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, state: 'offline', error: 'You appear to be offline.' };
    }

    const origin = session.origin || (await window.PT_AUTH.getEnvConfig()).origin;
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      window.PT_CONFIG.REQUEST_TIMEOUT_MS
    );

    try {
      const headers = {
        Authorization: `Bearer ${session.accessToken}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      };

      const res = await fetch(`${origin}${path}`, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Handle explicit 401 expiry vs revocation
      if (res.status === 401) {
        const json = await res.json().catch(() => ({}));
        if (json.code === 'token_expired' && !retried) {
          const refreshed = await window.PT_AUTH.refreshSession(session);
          if (!refreshed.ok) {
            return {
              ok: false,
              state: refreshed.state,
              error: refreshed.message || 'Session expired.',
            };
          }
          return request(path, options, true);
        }
        return {
          ok: false,
          state: 'expired',
          error: json.error || 'Session expired or revoked. Please reconnect.',
        };
      }

      // Transient server errors preserve valid session
      if (res.status >= 500 || res.status === 429) {
        const json = await res.json().catch(() => ({}));
        return {
          ok: false,
          state: 'connection_error',
          status: res.status,
          error: json.error || 'Server temporarily unavailable. Please retry.',
        };
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          state: 'request_error',
          status: res.status,
          error: json.error || `Request failed (${res.status}).`,
        };
      }

      return { ok: true, state: 'connected', data: json.data };
    } catch (err) {
      clearTimeout(timeoutId);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { ok: false, state: 'offline', error: 'You appear to be offline.' };
      }
      if (err && err.name === 'AbortError') {
        return { ok: false, state: 'connection_error', error: 'Request timed out.' };
      }
      return { ok: false, state: 'connection_error', error: 'Cannot reach ProgressTracker.' };
    }
  }

  async function dedupedWrite(key, fn) {
    if (inFlightKeys.has(key)) {
      return { ok: false, state: 'duplicate', error: 'Already saving…' };
    }
    inFlightKeys.add(key);
    try {
      return await fn();
    } finally {
      inFlightKeys.delete(key);
    }
  }

  return {
    getToday: () => request('/api/extension/today', { method: 'GET' }),

    createTask: (payload) =>
      dedupedWrite('create-task', () =>
        request('/api/extension/tasks', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      ),

    updateTask: (id, payload) =>
      dedupedWrite(`update-task:${id}`, () =>
        request(`/api/extension/tasks/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      ),

    toggleTask: (id, status) =>
      dedupedWrite(`toggle-task:${id}`, () =>
        request(`/api/extension/tasks/${encodeURIComponent(id)}/toggle`, {
          method: 'POST',
          body: JSON.stringify({ status }),
        })
      ),

    deleteTask: (id) =>
      dedupedWrite(`delete-task:${id}`, () =>
        request(`/api/extension/tasks/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        })
      ),

    createHabit: (payload) =>
      dedupedWrite('create-habit', () =>
        request('/api/extension/habits', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      ),

    updateHabit: (id, payload) =>
      dedupedWrite(`update-habit:${id}`, () =>
        request(`/api/extension/habits/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      ),

    toggleHabitLog: (id, date) =>
      dedupedWrite(`toggle-habit:${id}:${date || 'today'}`, () =>
        request(`/api/extension/habits/${encodeURIComponent(id)}/log`, {
          method: 'POST',
          body: JSON.stringify(date ? { date } : {}),
        })
      ),

    deleteHabit: (id) =>
      dedupedWrite(`delete-habit:${id}`, () =>
        request(`/api/extension/habits/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        })
      ),

    getFocusTimer: () => request('/api/extension/focus-timer', { method: 'GET' }),

    focusTimerAction: (payload) =>
      dedupedWrite(
        payload && payload.action === 'complete'
          ? `focus-timer-complete:${payload.sessionId}`
          : 'focus-timer-action',
        () =>
          request('/api/extension/focus-timer', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
      ),
  };
})();

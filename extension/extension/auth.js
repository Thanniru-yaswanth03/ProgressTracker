'use strict';

/**
 * Secure PKCE S256 OAuth-style authentication client for ProgressTracker Chrome Extension.
 * Uses chrome.identity.launchWebAuthFlow + chrome.storage.local only.
 * Never reads or copies website cookies.
 */
window.PT_AUTH = (() => {
  const SESSION_KEY = 'pt.ext.session.v1';
  const ENV_KEY = 'pt.ext.env.v1';
  const TIMER_KEY = 'pt.ext.timer.v1';
  const PENDING_COMPLETE_KEY = 'pt.ext.pending_completion.v1';

  const hasChromeStorage = () =>
    typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);
  const hasChromeIdentity = () =>
    typeof chrome !== 'undefined' && Boolean(chrome.identity && chrome.identity.launchWebAuthFlow);

  async function storageGet(key) {
    if (hasChromeStorage()) {
      const result = await chrome.storage.local.get(key);
      return result[key] ?? null;
    }
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function storageSet(key, value) {
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [key]: value });
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore fallback storage errors
    }
  }

  async function storageRemove(key) {
    if (hasChromeStorage()) {
      await chrome.storage.local.remove(key);
      return;
    }
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore fallback storage errors
    }
  }

  function base64UrlEncode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function randomBase64Url(lengthBytes = 32) {
    const bytes = new Uint8Array(lengthBytes);
    crypto.getRandomValues(bytes);
    return base64UrlEncode(bytes);
  }

  async function generatePkce() {
    const verifier = randomBase64Url(32); // 43 chars
    const encoded = new TextEncoder().encode(verifier);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    const challenge = base64UrlEncode(new Uint8Array(digest));
    return { verifier, challenge, method: 'S256' };
  }

  async function getEnvConfig() {
    const savedId = await storageGet(ENV_KEY);
    const envs = window.PT_CONFIG.ENVS;
    if (savedId && envs[savedId]) return envs[savedId];
    return envs[window.PT_CONFIG.DEFAULT_ENV];
  }

  async function setEnvConfig(envId) {
    if (!window.PT_CONFIG.ENVS[envId]) return getEnvConfig();
    await storageSet(ENV_KEY, envId);
    return window.PT_CONFIG.ENVS[envId];
  }

  async function getSession() {
    const session = await storageGet(SESSION_KEY);
    if (!session || typeof session !== 'object') return null;
    if (!session.accessToken || !session.refreshToken || !session.user) return null;
    return session;
  }

  function notifyServiceWorker(msg) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(msg).catch(() => {});
      }
    } catch {
      // Ignore in standalone preview mode
    }
  }

  async function saveTimerCache(timer) {
    await storageSet(TIMER_KEY, timer);
    notifyServiceWorker({ type: 'PT_TIMER_SYNC_ALARM', timer });
  }

  async function getTimerCache() {
    return await storageGet(TIMER_KEY);
  }

  async function clearSession() {
    await storageRemove(SESSION_KEY);
    await storageRemove(TIMER_KEY);
    await storageRemove(PENDING_COMPLETE_KEY);
    notifyServiceWorker({ type: 'PT_TIMER_CLEAR' });
  }

  async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      window.PT_CONFIG.REQUEST_TIMEOUT_MS
    );
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  function classifyNetworkError(err) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { state: 'offline', message: 'You appear to be offline.' };
    }
    if (err && err.name === 'AbortError') {
      return { state: 'connection_error', message: 'Request timed out. Please retry.' };
    }
    return { state: 'connection_error', message: 'Cannot reach ProgressTracker.' };
  }

  /**
   * Starts interactive sign-in & consent via the existing ProgressTracker website.
   */
  async function connect() {
    if (!hasChromeIdentity()) {
      return {
        ok: false,
        state: 'connection_error',
        message: 'Load this folder as an unpacked Chrome extension to connect.',
      };
    }

    const env = await getEnvConfig();
    const extensionId = chrome.runtime.id;
    const redirectUri = chrome.identity.getRedirectURL('cb');
    const pkce = await generatePkce();
    const state = randomBase64Url(24);

    const authUrl = new URL('/extension/connect', env.origin);
    authUrl.searchParams.set('extension_id', extensionId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('code_challenge', pkce.challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('state', state);

    let callbackUrl;
    try {
      callbackUrl = await chrome.identity.launchWebAuthFlow({
        url: authUrl.toString(),
        interactive: true,
      });
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (msg.toLowerCase().includes('cancel') || msg.toLowerCase().includes('closed')) {
        return { ok: false, state: 'signed_out', message: 'Connection cancelled.' };
      }
      return { ok: false, state: 'connection_error', message: 'Could not open sign-in window.' };
    }

    if (!callbackUrl) {
      return { ok: false, state: 'signed_out', message: 'Connection cancelled.' };
    }

    let parsed;
    try {
      parsed = new URL(callbackUrl);
    } catch {
      return { ok: false, state: 'connection_error', message: 'Invalid callback response.' };
    }

    if (parsed.searchParams.get('error')) {
      return { ok: false, state: 'signed_out', message: 'Authorization denied.' };
    }

    const returnedState = parsed.searchParams.get('state');
    const code = parsed.searchParams.get('code');
    if (!code || returnedState !== state) {
      return {
        ok: false,
        state: 'connection_error',
        message: 'Security verification failed (state mismatch).',
      };
    }

    try {
      const res = await fetchWithTimeout(`${env.origin}/api/extension/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          code,
          code_verifier: pkce.verifier,
          extension_id: extensionId,
          redirect_uri: redirectUri,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data) {
        return {
          ok: false,
          state: res.status >= 500 ? 'connection_error' : 'signed_out',
          message: json.error || 'Could not complete sign-in.',
        };
      }

      const session = {
        ...json.data,
        origin: env.origin,
        extensionId,
      };
      // Clear any previous account's timer cache before saving new session
      await storageRemove(TIMER_KEY);
      await storageRemove(PENDING_COMPLETE_KEY);
      await storageSet(SESSION_KEY, session);
      return { ok: true, state: 'connected', session };
    } catch (err) {
      const classified = classifyNetworkError(err);
      return { ok: false, ...classified };
    }
  }

  // Single-flight refresh mutex prevents concurrent token rotation races
  let refreshInFlight = null;

  async function refreshSession(currentSession) {
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = (async () => {
      const extensionId =
        currentSession.extensionId ||
        (hasChromeIdentity() ? chrome.runtime.id : '');
      const origin = currentSession.origin || (await getEnvConfig()).origin;

      try {
        const res = await fetchWithTimeout(`${origin}/api/extension/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            grant_type: 'refresh_token',
            refresh_token: currentSession.refreshToken,
            extension_id: extensionId,
          }),
        });

        // Transient server/DB errors MUST NOT wipe a valid session
        if (res.status >= 500 || res.status === 429) {
          return {
            ok: false,
            state: 'connection_error',
            session: currentSession,
            message: 'Server temporarily unavailable. Your session is safe.',
          };
        }

        const json = await res.json().catch(() => ({}));
        if (res.status === 401 || !res.ok || !json.data) {
          await clearSession();
          return {
            ok: false,
            state: 'expired',
            session: null,
            message: json.error || 'Session expired. Please reconnect.',
          };
        }

        const nextSession = {
          ...json.data,
          origin,
          extensionId,
        };
        await storageSet(SESSION_KEY, nextSession);
        return { ok: true, state: 'connected', session: nextSession };
      } catch (err) {
        const classified = classifyNetworkError(err);
        return { ok: false, ...classified, session: currentSession };
      }
    })();

    try {
      return await refreshInFlight;
    } finally {
      refreshInFlight = null;
    }
  }

  /**
   * Validates the stored session on popup open.
   * Refreshes transparently when close to expiry.
   * Preserves valid sessions across offline/network/503 errors.
   */
  async function verifySession() {
    const session = await getSession();
    if (!session) {
      return { ok: false, state: 'signed_out', session: null };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        ok: false,
        state: 'offline',
        session,
        message: 'Offline. Reconnect to sync.',
      };
    }

    const accessExpMs = Date.parse(session.accessExpiresAt || '');
    const needsProactiveRefresh =
      !Number.isFinite(accessExpMs) ||
      accessExpMs - Date.now() <= window.PT_CONFIG.REFRESH_SKEW_MS;

    let activeSession = session;
    if (needsProactiveRefresh) {
      const refreshed = await refreshSession(session);
      if (!refreshed.ok) return refreshed;
      activeSession = refreshed.session;
    }

    try {
      const origin = activeSession.origin || (await getEnvConfig()).origin;
      const res = await fetchWithTimeout(`${origin}/api/extension/session`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${activeSession.accessToken}` },
      });

      if (res.status >= 500 || res.status === 429) {
        return {
          ok: false,
          state: 'connection_error',
          session: activeSession,
          message: 'Server temporarily unavailable. Your session is safe.',
        };
      }

      if (res.status === 401) {
        const json = await res.json().catch(() => ({}));
        if (json.code === 'token_expired') {
          return await refreshSession(activeSession);
        }
        await clearSession();
        return {
          ok: false,
          state: 'expired',
          session: null,
          message: json.error || 'Session expired or revoked. Please reconnect.',
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          state: 'connection_error',
          session: activeSession,
          message: 'Could not verify session.',
        };
      }

      const json = await res.json();
      const updated = {
        ...activeSession,
        user: json.data.user,
        accessExpiresAt: json.data.session.accessExpiresAt,
        refreshExpiresAt: json.data.session.refreshExpiresAt,
      };
      await storageSet(SESSION_KEY, updated);
      return { ok: true, state: 'connected', session: updated };
    } catch (err) {
      const classified = classifyNetworkError(err);
      return { ok: false, ...classified, session: activeSession };
    }
  }

  /**
   * Revokes the current extension session server-side (best-effort) and clears local tokens.
   */
  async function disconnect() {
    const session = await getSession();
    if (session) {
      const origin = session.origin || (await getEnvConfig()).origin;
      try {
        await fetchWithTimeout(`${origin}/api/extension/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: JSON.stringify({ refresh_token: session.refreshToken }),
        });
      } catch {
        // Still clear local state even if offline
      }
    }
    await clearSession();
    return { ok: true, state: 'signed_out', session: null };
  }

  return {
    getEnvConfig,
    setEnvConfig,
    getSession,
    connect,
    verifySession,
    refreshSession,
    disconnect,
    saveTimerCache,
    getTimerCache,
  };
})();

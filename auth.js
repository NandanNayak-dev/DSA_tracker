(() => {
  const API_BASE = String(window.DSA_API_BASE_URL || '').replace(/\/+$/, '');
  const KEYS = {
    progress: 'dsa-progress-sheet-v1',
    solveDates: 'dsa-hell-solve-days-v1',
    history: 'dsa-hell-history-v1',
  };
  const TOKEN_KEY = 'dsa-tracker-session-token';
  const RELOAD_KEY = 'dsa-tracker-data-reloaded';
  const originalSetItem = Storage.prototype.setItem;
  let token = '';
  let syncTimer;
  let syncInProgress = false;
  let syncRequested = false;
  let statusElement;

  const overlay = document.createElement('div');
  overlay.className = 'access-overlay';
  overlay.innerHTML = `
    <form class="access-card">
      <h1>DSA Tracker</h1>
      <p>Enter your name and password to access your progress.</p>
      <label>Name<input name="name" autocomplete="username" required minlength="3" maxlength="32"></label>
      <label>Password<div class="password-field"><input name="password" type="password" inputmode="numeric" pattern="[0-9]{4}" autocomplete="current-password" required minlength="4" maxlength="4" placeholder="4-digit PIN"><button type="button" class="password-toggle" aria-label="Show password" aria-pressed="false" title="Show password"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button></div></label>
      <button type="submit">Continue</button>
      <p class="access-message" role="status" aria-live="polite"></p>
      <small>First time? Your account is created when you continue.</small>
    </form>`;
  function showBlankScreen(durationMs) {
    const blank = document.createElement('div');
    blank.style.cssText = 'position:fixed;inset:0;z-index:10001;background:#080a09';
    document.body.append(blank);
    if (durationMs) {
      setTimeout(() => blank.remove(), durationMs);
    }
    return blank;
  }

  if (!token) {
    document.body.append(overlay);
  } else {
    showBlankScreen(2000);
  }

  const style = document.createElement('style');
  style.textContent = `
    .access-overlay{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:20px;background:rgba(5,8,6,.94);color:#f0f3f1;font:14px/1.5 "Segoe UI",Arial,sans-serif}
    .access-card{width:min(100%,390px);padding:28px;border:1px solid #29332d;border-radius:16px;background:#0d100f;box-shadow:0 20px 70px #0008}
    .access-card button[type="submit"]{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px}
    .btn-spinner{width:18px;height:18px;border:2.5px solid rgba(6,17,10,.25);border-top-color:#06110a;border-radius:50%;animation:btn-spin .7s linear infinite}
    @keyframes btn-spin{to{transform:rotate(360deg)}}
    .access-card h1{margin:0 0 7px;font-size:25px}.access-card p{color:#a3ada7}.access-card label{display:grid;gap:6px;margin:17px 0;color:#dfe6e2;font-weight:600}
    .password-field{position:relative;display:flex;align-items:center}
    .password-field input{width:100%;padding-right:42px}
    .access-card .password-toggle{position:absolute;right:8px;top:50%;transform:translateY(-50%);display:grid;place-items:center;width:28px;height:28px;min-width:0;padding:0;margin:0;border:0;border-radius:6px;background:transparent;color:#a3ada7;cursor:pointer}
    .access-card .password-toggle:hover{color:#f0f3f1;background:rgba(255,255,255,.08)}
    .access-card input{height:44px;padding:0 12px;border:1px solid #39433d;border-radius:8px;background:#111613;color:#f0f3f1;font:inherit}
    .access-card button{width:100%;height:44px;margin-top:8px;border:0;border-radius:8px;background:#22c55e;color:#07110a;font:700 14px/1 "Segoe UI",Arial,sans-serif;cursor:pointer}
    .access-card button:disabled{opacity:.6;cursor:wait}.access-card small{display:block;margin-top:14px;color:#9ca6a1}
    .access-message{min-height:21px;margin:10px 0 0;color:#fca5a5!important;font-size:13px}
    .tracker-account{display:flex;align-items:center;gap:10px;margin-left:auto;color:#aab4ae;font-size:12px}
    .tracker-account button{padding:7px 10px;border:1px solid #39433d;border-radius:7px;background:#111613;color:#f0f3f1;cursor:pointer}
    .tracker-sync-error{position:fixed;z-index:9999;left:16px;bottom:16px;display:flex;align-items:center;gap:12px;max-width:calc(100vw - 32px);padding:11px 14px;border:1px solid #744242;border-radius:8px;background:#291717;color:#ffe1e1;font:13px/1.4 "Segoe UI",Arial,sans-serif}
    .tracker-sync-error button{border:1px solid #b98c8c;border-radius:6px;background:transparent;color:inherit;padding:5px 8px;cursor:pointer}`;
  document.head.append(style);

  function localData() {
    const parse = (key, fallback) => {
      try {
        const value = localStorage.getItem(key);
        if (value === null) return fallback;
        const parsed = JSON.parse(value);
        const valid = Array.isArray(fallback)
          ? Array.isArray(parsed)
          : parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
        return valid ? parsed : fallback;
      } catch (error) {
        console.error(`Unable to read local tracker data (${key}).`, error);
        return fallback;
      }
    };
    return {
      progress: parse(KEYS.progress, {}),
      solveDates: parse(KEYS.solveDates, {}),
      history: parse(KEYS.history, []),
    };
  }

  function dataIsEmpty(data) {
    return !Object.keys(data.progress).length &&
      !Object.keys(data.solveDates).length &&
      !data.history.length;
  }

  function applyData(data) {
    const values = {
      [KEYS.progress]: data.progress,
      [KEYS.solveDates]: data.solveDates,
      [KEYS.history]: data.history,
    };
    for (const [key, value] of Object.entries(values)) {
      originalSetItem.call(localStorage, key, JSON.stringify(value));
    }
  }

  async function request(path, options = {}) {
    if (!API_BASE) throw new Error('Cloud sync is not configured yet.');
    const headers = new Headers(options.headers || {});
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (options.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    if (response.status === 204) return null;
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || `Request failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function setMessage(message) {
    overlay.querySelector('.access-message').textContent = message;
  }

  function showSyncError(message) {
    if (!statusElement) {
      statusElement = document.createElement('div');
      statusElement.className = 'tracker-sync-error';
      statusElement.setAttribute('role', 'alert');
      document.body.append(statusElement);
    }
    statusElement.replaceChildren(document.createTextNode(message));
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry';
    retry.addEventListener('click', () => syncData().catch(() => {}));
    statusElement.append(retry);
  }

  function clearSyncError() {
    if (statusElement) statusElement.remove();
    statusElement = null;
  }

  async function syncData() {
    if (syncInProgress) {
      syncRequested = true;
      return;
    }
    syncInProgress = true;
    try {
      do {
        syncRequested = false;
        await request('/api/data', {
          method: 'PUT',
          body: JSON.stringify({ data: localData() }),
        });
      } while (syncRequested);
      clearSyncError();
    } catch (error) {
      showSyncError(`Could not sync progress: ${error.message}`);
      throw error;
    } finally {
      syncInProgress = false;
    }
  }

  function enableSync(name) {
    const greetingEl = document.getElementById('greetingName');
    if (greetingEl && name) {
      greetingEl.textContent = `${name}!`;
    }
    Storage.prototype.setItem = function (key, value) {
      originalSetItem.call(this, key, value);
      if (this === localStorage && Object.values(KEYS).includes(key)) {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => syncData().catch(() => {}), 400);
      }
    };

    const header = document.querySelector('header');
    if (header) {
      const account = document.createElement('div');
      account.className = 'tracker-account';
      const label = document.createElement('span');
      label.textContent = `Signed in as ${name}`;
      const logout = document.createElement('button');
      logout.type = 'button';
      logout.textContent = 'Log out';
      logout.addEventListener('click', () => {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(RELOAD_KEY);
        applyData({ progress: {}, history: {}, solveDays: {} });
        window.location.reload();
      });
      account.append(label, logout);
      header.append(account);
    }
  }

  async function loadAccountData() {
    const result = await request('/api/data');
    const current = localData();
    if (JSON.stringify(current) !== JSON.stringify(result.data)) {
      if (sessionStorage.getItem(RELOAD_KEY) !== token) {
        applyData(result.data);
        sessionStorage.setItem(RELOAD_KEY, token);
        window.location.reload();
        return false;
      }
    }
    sessionStorage.removeItem(RELOAD_KEY);
    return true;
  }

  async function establishSession(session) {
    token = session.token;
    sessionStorage.setItem(TOKEN_KEY, token);
    const currentUser = await request('/api/me');
    const ready = await loadAccountData();
    if (ready) {
      const greetingEl = document.getElementById('greetingName');
      if (greetingEl && currentUser && currentUser.name) {
        greetingEl.textContent = `${currentUser.name}!`;
      }
      enableSync(currentUser.name);
      overlay.remove();
    }
  }

  const eyeSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const eyeOffSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const passwordInput = overlay.querySelector('input[name="password"]');
  const passwordToggle = overlay.querySelector('.password-toggle');
  if (passwordInput && passwordToggle) {
    passwordToggle.addEventListener('click', () => {
      const show = passwordInput.type === 'password';
      passwordInput.type = show ? 'text' : 'password';
      passwordToggle.innerHTML = show ? eyeOffSvg : eyeSvg;
      passwordToggle.setAttribute('aria-pressed', String(show));
      passwordToggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      passwordToggle.title = show ? 'Hide password' : 'Show password';
    });
  }

  overlay.querySelector('form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const name = form.elements.name.value.trim();
    const password = form.elements.password.value;
    button.disabled = true;
    button.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>';
    setMessage('');
    try {
      const session = await request('/api/auth/access', {
        method: 'POST',
        body: JSON.stringify({ name, password }),
      });
      const blank = showBlankScreen();
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await establishSession(session, session.created);
      blank.remove();
    } catch (error) {
      button.disabled = false;
      button.textContent = 'Continue';
      if (error.status === 401 && token) {
        token = '';
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(RELOAD_KEY);
      }
      setMessage(error.message);
    } finally {
      button.disabled = false;
    }
  });

  async function initialize() {
    if (!API_BASE) {
      setMessage('Cloud sync needs the deployed API URL in api-config.js.');
      return;
    }
    token = sessionStorage.getItem(TOKEN_KEY) || '';
    if (!token) return;
    try {
      const currentUser = await request('/api/me');
      const ready = await loadAccountData();
      if (ready) {
        enableSync(currentUser.name);
        overlay.remove();
      }
    } catch (error) {
      if (error.status === 401) {
        token = '';
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(RELOAD_KEY);
      } else {
        setMessage(`Unable to connect to the tracker: ${error.message}`);
      }
    }
  }

  initialize();
})();

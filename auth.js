import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';

const SESSION_MAX_AGE_MS = 60 * 60 * 1000;
const SESSION_DEADLINE_KEY = 'sadeeque_admin_session_deadline_v1';

export const supabase = createClient(window.SADEEQUE_SUPABASE_URL, window.SADEEQUE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

// Enforce a fixed one-hour lifetime from the successful password login.
// The deadline is persistent across reloads/browser closes and shared by tabs
// on this browser. It is checked again whenever a page asks for the session.
const auth = supabase.auth;
const originalGetSession = auth.getSession.bind(auth);
const originalSignInWithPassword = auth.signInWithPassword.bind(auth);
const originalSignOut = auth.signOut.bind(auth);
let expiryTimer = null;

function readDeadline() {
  try {
    const value = Number(localStorage.getItem(SESSION_DEADLINE_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function clearExpiryTimer() {
  if (expiryTimer !== null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
}

async function expireAdminSession(redirect = true) {
  clearExpiryTimer();
  try { localStorage.removeItem(SESSION_DEADLINE_KEY); } catch {}
  await originalSignOut({ scope: 'local' });
  if (redirect && !/\/login\.html$/i.test(location.pathname)) {
    location.replace('login.html?logout=expired');
  }
}

function scheduleExpiry(deadline) {
  clearExpiryTimer();
  const remaining = deadline - Date.now();
  if (remaining <= 0) {
    void expireAdminSession();
    return;
  }
  expiryTimer = setTimeout(() => void expireAdminSession(), Math.min(remaining, 2147483000));
}

auth.signInWithPassword = async (...args) => {
  const result = await originalSignInWithPassword(...args);
  if (!result.error && result.data?.session) {
    const deadline = Date.now() + SESSION_MAX_AGE_MS;
    try { localStorage.setItem(SESSION_DEADLINE_KEY, String(deadline)); } catch {}
    scheduleExpiry(deadline);
  }
  return result;
};

auth.getSession = async () => {
  const result = await originalGetSession();
  if (result.data?.session) {
    const deadline = readDeadline();
    if (!deadline || Date.now() >= deadline) {
      await expireAdminSession(false);
      return { data: { session: null }, error: result.error };
    }
    scheduleExpiry(deadline);
  } else {
    clearExpiryTimer();
  }
  return result;
};

auth.signOut = async (...args) => {
  clearExpiryTimer();
  try { localStorage.removeItem(SESSION_DEADLINE_KEY); } catch {}
  return originalSignOut(...args);
};

// A phone/browser may suspend JavaScript while locked. Re-check immediately
// when the page becomes visible again, including after the browser is reopened.
if (typeof window !== 'undefined') {
  window.addEventListener('pageshow', () => {
    const deadline = readDeadline();
    if (deadline) scheduleExpiry(deadline);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const deadline = readDeadline();
      if (deadline && Date.now() >= deadline) void expireAdminSession();
      else if (deadline) scheduleExpiry(deadline);
    }
  });
  window.addEventListener('storage', event => {
    if (event.key === SESSION_DEADLINE_KEY && event.newValue === null) {
      clearExpiryTimer();
      void originalSignOut({ scope: 'local' });
      if (!/\/login\.html$/i.test(location.pathname)) location.replace('login.html');
    }
  });
}

export async function setupIsComplete() {
  const { data, error } = await supabase.from('admin_setup_status').select('completed').eq('singleton', true).single();
  if (error) throw error;
  return data.completed === true;
}
export function showMessage(el, message, isError = true) {
  el.textContent = message;
  el.dataset.state = isError ? 'error' : 'success';
  el.hidden = false;
}

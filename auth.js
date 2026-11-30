import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';
export const supabase = createClient(window.SADEEQUE_SUPABASE_URL, window.SADEEQUE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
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

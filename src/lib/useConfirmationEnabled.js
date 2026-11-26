import { useEffect, useState } from 'react';
import { api, getToken } from './api';

// شركات التأكيد في مرحلة تجريبية: الـ API يقرر لكل تاجر (أدمن / حساب تجريبي / مفتوحة للجميع).
// جواب واحد لكل حساب (التطبيق يبدّل بين عدة حسابات) تتشاركه كل الصفحات.
const cache = new Map(); // token → Promise<boolean>

export function confirmationEnabled(token = getToken()) {
  if (!token) return Promise.resolve(false);
  if (!cache.has(token)) {
    cache.set(token, api
      .get('/confirmation/me')
      .then(({ data }) => data?.merchantEnabled === true)
      .catch(() => {
        cache.delete(token); // فشل مؤقت: نعيد المحاولة في المرة القادمة
        return false;
      }));
  }
  return cache.get(token);
}

/** null = لم يُعرف بعد، true/false = الجواب */
export default function useConfirmationEnabled(token = getToken()) {
  const [state, setState] = useState({ token: null, enabled: null });
  useEffect(() => {
    let alive = true;
    confirmationEnabled(token).then((enabled) => { if (alive) setState({ token, enabled }); });
    return () => { alive = false; };
  }, [token]);
  return state.token === token ? state.enabled : null;
}

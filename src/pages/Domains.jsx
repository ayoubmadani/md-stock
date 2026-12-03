// الدومين: معلومات الربط في الأعلى، ثم تبويبات (روابط المتجر / المخصصة / صفحات الهبوط) بأزرار تحقق، ربط، فسخ، حذف
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Search, Wrench, ExternalLink, Globe, LayoutTemplate, Link2, Loader2, MoreHorizontal, Package, Plus, RefreshCw, Star, Trash2, Unlink, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { normalizeDomain } from '../lib/store-setup';
import { DNS_RECORD, filterDomains, groupDomains, suggestSubdomain } from '../lib/domains';

const box = 'rounded-2xl bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800/80';

function CopyRow({ label, value }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1200); } catch { /* المتصفح منع النسخ */ }
  };
  return (
    <button type="button" onClick={copy} className="flex items-center gap-3 w-full px-3 py-2.5 text-start">
      <span className="w-14 shrink-0 text-xs font-semibold text-gray-500">{label}</span>
      <span className="flex-1 font-mono font-bold text-[15px] text-start" dir="ltr">{value}</span>
      {done ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Copy className="w-4 h-4 text-indigo-500 shrink-0" />}
    </button>
  );
}

// سطر دومين (أو رابط فرعي .mdstore.top بنفس المعاملة): الحالة والاسم وصفحة الهبوط المربوطة،
// زر واحد واضح («فتح»، أو «تحقّق» للدومين المنتظر) وباقي الأوامر بأسمائها في قائمة «⋯» — الحذف آخرها بالأحمر
function DomainRow({ d, page, busy, onCheck, onLink, onUnlink, onRemove }) {
  const { t } = useTranslation();
  const sub = d.domain.endsWith('.mdstore.top');
  const pending = !sub && !d.isActive;
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (menu.current && !menu.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(`https://${d.domain}`); setCopied(true); setTimeout(() => { setCopied(false); setOpen(false); }, 900); } catch { /* المتصفح منع النسخ */ }
  };
  const run = (fn) => () => { setOpen(false); fn(); };
  // ضغط مطوّل على الصف = نسخ الرابط (والضغط العادي يفتح المتجر)
  const hold = useRef({ timer: null, copied: false, x: 0, y: 0 });
  const holdStart = (e) => {
    hold.current.copied = false; hold.current.x = e.clientX; hold.current.y = e.clientY;
    clearTimeout(hold.current.timer);
    hold.current.timer = setTimeout(async () => {
      hold.current.copied = true;
      try { await navigator.clipboard.writeText(`https://${d.domain}`); toast.success(t('domains.link_copied')); } catch { /* المتصفح منع النسخ */ }
      if (navigator.vibrate) navigator.vibrate(30);
    }, 550);
  };
  const holdMove = (e) => { if (Math.abs(e.clientX - hold.current.x) > 10 || Math.abs(e.clientY - hold.current.y) > 10) clearTimeout(hold.current.timer); };
  const holdEnd = () => clearTimeout(hold.current.timer);
  const rowClick = (e) => { if (hold.current.copied) { e.preventDefault(); hold.current.copied = false; } };
  const item = 'w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-semibold text-start rounded-lg hover:bg-gray-50 dark:hover:bg-zinc-800 disabled:opacity-60';
  return (
    <div className="flex items-center gap-2 px-3 py-2.5">
      {/* الصف نفسه يفتح المتجر على هذا الدومين */}
      <a href={`https://${d.domain}`} target="_blank" rel="noreferrer"
        onPointerDown={holdStart} onPointerMove={holdMove} onPointerUp={holdEnd} onPointerLeave={holdEnd} onPointerCancel={holdEnd}
        onClick={rowClick} onContextMenu={(e) => e.preventDefault()}
        style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
        className="flex-1 min-w-0 space-y-0.5 -my-1 py-1 rounded-lg active:bg-gray-50 dark:active:bg-zinc-800/60">
        <p className="flex items-center gap-2 font-bold text-sm min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${d.isActive ? 'bg-emerald-500' : 'bg-amber-400'}`} />
          <span className="truncate"><bdi dir="ltr">{d.domain}</bdi></span>
          <ExternalLink className="w-3.5 h-3.5 text-gray-400 shrink-0" />
        </p>
        <p className="flex items-center gap-1.5 text-[11px] font-semibold min-w-0 ps-4">
          <span className={`shrink-0 ${d.isActive ? 'text-gray-500' : 'text-amber-500'}`}>{d.isActive ? t('domains.status_active') : t('domains.status_pending')}</span>
          {d.scope === 'landing_page' && <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-600 dark:bg-purple-500/10 min-w-0"><LayoutTemplate className="w-3 h-3 shrink-0" /><span className="truncate">{d.builderPage?.name || page?.name || (d.splitTestId ? t('domains.split_test') : t('domains.landing_page'))}</span></span>}
          {d.scope === 'product' && <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-600 dark:bg-amber-500/10 min-w-0"><Package className="w-3 h-3 shrink-0" /><span className="truncate">{t('product_links.product_badge')}</span></span>}
        </p>
      </a>

      {/* الدومين المنتظر: «تحقّق» ظاهر — هو ما يحتاجه التاجر وقتها */}
      {pending && (
        <button type="button" disabled={busy} onClick={onCheck} className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold bg-indigo-600 text-white disabled:opacity-60">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}{t('domains.check')}
        </button>
      )}

      <div ref={menu} className="relative shrink-0">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={t('domains.more_actions')} title={t('domains.more_actions')}
          className={`w-9 h-9 flex items-center justify-center rounded-xl border ${open ? 'border-indigo-300 bg-indigo-50 text-indigo-600 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300' : 'border-gray-200 dark:border-zinc-700 text-gray-500'}`}>
          <MoreHorizontal className="w-4 h-4" />
        </button>
        {open && (
          <div role="menu" className="absolute z-30 top-full mt-1.5 end-0 w-56 p-1.5 rounded-2xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl">
            <button type="button" role="menuitem" onClick={copy} className={item}>
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-gray-400" />}{copied ? t('domains.copied', 'تم النسخ') : t('domains.copy')}
            </button>
            {d.scope === 'store'
              ? !d.isCanonical && <button type="button" role="menuitem" disabled={busy} onClick={run(onLink)} className={item}><Link2 className="w-4 h-4 text-gray-400" />{t('domains.link_menu')}</button>
              : <button type="button" role="menuitem" disabled={busy} onClick={run(onUnlink)} className={item}><Unlink className="w-4 h-4 text-gray-400" />{t('domains.unlink_menu')}</button>}
            {pending && <button type="button" role="menuitem" disabled={busy} onClick={run(onCheck)} className={item}><RefreshCw className="w-4 h-4 text-gray-400" />{t('domains.check_menu')}</button>}
            <div className="my-1 border-t border-gray-100 dark:border-zinc-800" />
            <button type="button" role="menuitem" disabled={busy} onClick={run(onRemove)} className={`${item} text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10`}><Trash2 className="w-4 h-4" />{t('domains.delete_menu')}</button>
          </div>
        )}
      </div>
    </div>
  );
}

const TABS = ['store', 'custom', 'pages', 'tests'];

export default function DomainsPage() {
  const { t } = useTranslation();
  const { storeId, isOwner } = useAuth();
  const [domains, setDomains] = useState(null);
  const [limit, setLimit] = useState(null);
  const [value, setValue] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(null);
  const [sheet, setSheet] = useState(false);
  const [tab, setTab] = useState('store');
  const [pages, setPages] = useState([]);
  const [linking, setLinking] = useState(null); // الدومين الذي نختار له صفحة هبوط
  const [info, setInfo] = useState(false); // نافذة معلومات الربط
  const [q, setQ] = useState('');
  // دومين جديد: يعرض المتجر أو صفحة هبوط (القائمة تبقى ظاهرة ومعطّلة للمتجر)
  const [toPage, setToPage] = useState(false);
  const [fixedFrom, setFixedFrom] = useState(null); // زر 🔧 مفعّل: ما كتبه التاجر قبل الإصلاح (لإرجاعه)
  const [pageId, setPageId] = useState('');

  const load = useCallback(() => {
    api.get(`/domain/store/${storeId}`).then((r) => setDomains(r.data || [])).catch(() => setDomains([]));
    api.get(`/domain/limit/${storeId}`).then((r) => setLimit(r.data?.limit ?? null)).catch(() => setLimit(null));
    api.get(`/builder-pages/store/${storeId}`).then((r) => setPages(Array.isArray(r.data) ? r.data : r.data?.data ?? [])).catch(() => setPages([]));
  }, [storeId]);
  useEffect(() => { load(); }, [load]);
  // القائمة من الـ API فيها isCanonical (الدومين الرئيسي) — تُعاد بعد كل تغيير لأن الرئيسي قد يتغيّر معه
  const refresh = () => api.get(`/domain/store/${storeId}`).then((r) => setDomains(r.data || [])).catch(() => {});

  // الدومين الرئيسي (يفهرسه جوجل) — يظهر في صندوقه وحده، لا في القائمة
  const [primarySheet, setPrimarySheet] = useState(false);
  const makePrimary = async (d) => {
    setBusy(d.id);
    try {
      const { data } = await api.patch('/domain/primary', { storeId, domainId: d.id });
      if (Array.isArray(data)) setDomains(data); else refresh();
      setPrimarySheet(false);
      toast.success(t('domains.primary_changed'));
    } catch (err) {
      toast.error(errorMessage(err, t('inventory.error')));
    } finally {
      setBusy(null);
    }
  };

  const full = limit != null && (domains?.length || 0) >= limit;

  const add = async (e) => {
    e.preventDefault();
    const domain = normalizeDomain(value);
    if (!domain) return toast.error(t('domains.invalid'));
    setAdding(true);
    try {
      const target = toPage ? (pageId || pages[0]?.id || '') : '';
      let { data } = await api.post('/domain', { domain, storeId });
      // لصفحة هبوط: يُربط بها مباشرة بعد الإنشاء
      if (target) {
        const r = await api.patch(`/domain/${data.id}/assign-page`, { builderPageId: target, storeId });
        data = { ...data, ...r.data, scope: 'landing_page', builderPageId: target };
      }
      setDomains((l) => [data, ...(l || [])]);
      setValue('');
      setFixedFrom(null);
      setSheet(false);
      setTab(target ? 'pages' : data.domain.endsWith('.mdstore.top') ? 'store' : 'custom');
      setToPage(false);
      toast.success(t('domains.added'));
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, t('inventory.error')));
    } finally {
      setAdding(false);
    }
  };

  const check = async (d) => {
    setBusy(d.id);
    try {
      const { data } = await api.patch(`/domain/sync/${d.id}`, {});
      if (data?.isActive) { setDomains((l) => l.map((x) => (x.id === d.id ? { ...x, isActive: true } : x))); toast.success(t('domains.active')); refresh(); }
      else toast.warning(t('domains.not_yet'));
    } catch (err) {
      toast.error(errorMessage(err, t('inventory.error')));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (d) => {
    if (!window.confirm(t('domains.confirm_delete', { domain: d.domain }))) return;
    setBusy(d.id);
    try {
      await api.post(`/domain/delete/${d.id}`, { storeId });
      setDomains((l) => l.filter((x) => x.id !== d.id));
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, t('inventory.error')));
    } finally {
      setBusy(null);
    }
  };

  // ربط دومين مخصص بصفحة هبوط، أو فسخه (يعود دومين متجر)
  const link = async (d, pageId) => {
    setBusy(d.id);
    try {
      const { data } = await api.patch(`/domain/${d.id}/assign-page`, { builderPageId: pageId, storeId });
      setDomains((l) => l.map((x) => (x.id === d.id ? { ...x, ...data, scope: 'landing_page', builderPageId: pageId } : x)));
      setLinking(null);
      setTab('pages');
      toast.success(t('domains.linked'));
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, t('inventory.error')));
    } finally {
      setBusy(null);
    }
  };
  const unlink = async (d) => {
    if (!window.confirm(t('domains.confirm_unlink', { domain: d.domain }))) return;
    setBusy(d.id);
    try {
      await api.patch(`/domain/${d.id}/unassign-page`, { storeId });
      setDomains((l) => l.map((x) => (x.id === d.id ? { ...x, scope: 'store', builderPageId: null, splitTestId: null, productId: null } : x)));
      toast.success(t('domains.unlinked'));
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, t('inventory.error')));
    } finally {
      setBusy(null);
    }
  };

  if (!domains) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>;
  const primary = domains.find((d) => d.isCanonical);
  const primaryChoices = domains.filter((d) => d.isActive && !d.splitTestId && (d.scope || 'store') === 'store');
  const groups = groupDomains(filterDomains(domains.filter((d) => !d.isCanonical), q, pages));
  const shown = groups[tab];

  return (
    <div className="max-w-xl mx-auto space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="font-bold">{t('nav.domains')}</h1>
        {limit != null && <span className={`text-xs font-bold px-2 py-1 rounded-lg ${full ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10' : 'bg-gray-100 dark:bg-zinc-800 text-gray-500'}`} dir="ltr">{domains.length} / {limit}</span>}
      </div>

      {/* معلومات الربط: سطر صغير، وزر «إظهار» يفتح نافذة السجل */}
      <div className={`${box} border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-b from-indigo-50/60 dark:from-indigo-500/10 px-3 py-2.5 flex items-center gap-3`}>
        <span className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0"><Link2 className="w-4 h-4" /></span>
        <p className="flex-1 font-bold text-sm">{t('domains.connect_title')}</p>
        <button type="button" onClick={() => setInfo(true)} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-600 dark:text-indigo-300 bg-indigo-100/70 dark:bg-indigo-500/15">{t('domains.show_info')}</button>
      </div>

      {/* الدومين الرئيسي: الذي يظهر في جوجل — «تغيير» يفتح نافذة الاختيار مع الشرح */}
      {primary && (
        <div className={`${box} border-amber-200 dark:border-amber-500/30 bg-gradient-to-b from-amber-50/70 dark:from-amber-500/10 px-3 py-2.5 flex items-center gap-3`}>
          <span className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0"><Star className="w-4 h-4 fill-current" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm">{t('domains.primary_title')}</p>
            <a href={`https://${primary.domain}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs font-mono font-bold text-amber-700 dark:text-amber-400 min-w-0">
              <bdi dir="ltr" className="truncate">{primary.domain}</bdi><ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
          <button type="button" onClick={() => setPrimarySheet(true)} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-500/15">{t('domains.primary_change')}</button>
        </div>
      )}

      {/* تبويبات القائمة */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-zinc-900">
        {TABS.map((k) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`py-2 rounded-lg text-xs font-bold ${tab === k ? 'bg-white dark:bg-zinc-800 shadow-sm' : 'text-gray-500'}`}>
            {t(`domains.tab_${k}`)} <span className="opacity-60" dir="ltr">{groups[k].length}</span>
          </button>
        ))}
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder={t('domains.search')}
          className="w-full ps-9 pe-3 py-2.5 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl text-sm outline-none focus:border-indigo-400" />
      </div>

      {/* صندوق بارتفاع الشاشة المتبقي (فوق الشريط السفلي)، والتمرير داخله */}
      <div className={`${box} h-[max(200px,calc(100dvh-415px))] md:h-[max(240px,calc(100dvh-380px))] overflow-y-auto overscroll-contain divide-y divide-gray-100 dark:divide-zinc-800`}>
        {shown.length === 0
          ? <div className="h-full flex flex-col items-center justify-center gap-2 text-gray-400"><Globe className="w-8 h-8" /><p className="text-sm">{t('domains.empty')}</p></div>
          : shown.map((d) => (
            <DomainRow key={d.id} d={d} page={pages.find((p) => p.id === d.builderPageId)} busy={busy === d.id}
              onCheck={() => check(d)} onLink={() => setLinking(d)} onUnlink={() => unlink(d)} onRemove={() => remove(d)} />
          ))}
      </div>

      {full ? (
        <p className="rounded-xl bg-gray-100 dark:bg-zinc-900 px-4 py-3 text-center text-xs text-gray-500">
          {t('domains.limit_short', { limit })}{isOwner && <> — <Link to="/subscription" className="font-bold text-indigo-600 dark:text-indigo-400">{t('domains.upgrade')}</Link></>}
        </p>
      ) : (
        <button type="button" onClick={() => setSheet(true)} className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 border-dashed border-gray-200 dark:border-zinc-700 text-sm font-bold text-indigo-600 dark:text-indigo-400">
          <Plus className="w-4 h-4" />{t('domains.add_new')}
        </button>
      )}

      {info && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={(e) => e.target === e.currentTarget && setInfo(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md p-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0"><Link2 className="w-5 h-5" /></span>
              <div className="flex-1">
                <p className="font-bold">{t('domains.connect_title')}</p>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">{t('domains.connect_desc')}</p>
              </div>
              <button type="button" onClick={() => setInfo(false)} className="p-1.5 rounded-lg text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            <div className="rounded-xl bg-gray-50 dark:bg-zinc-950 border border-gray-100 dark:border-zinc-800 divide-y divide-gray-100 dark:divide-zinc-800">
              {DNS_RECORD.map(([k, v]) => <CopyRow key={k} label={t(`domains.field_${k}`)} value={v} />)}
            </div>
            <p className="text-[11px] text-gray-400">{t('domains.dns_note')}</p>
          </div>
        </div>
      )}
      {primarySheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={(e) => e.target === e.currentTarget && setPrimarySheet(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md max-h-[80dvh] flex flex-col pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-start gap-3 p-4 border-b border-gray-100 dark:border-zinc-800">
              <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0"><Star className="w-5 h-5 fill-current" /></span>
              <div className="flex-1">
                <p className="font-bold">{t('domains.primary_title')}</p>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5 leading-relaxed">{t('domains.primary_desc')}</p>
              </div>
              <button type="button" onClick={() => setPrimarySheet(false)} className="p-1.5 rounded-lg text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {primaryChoices.map((d) => (
                <button key={d.id} type="button" disabled={!!busy || d.isCanonical} onClick={() => makePrimary(d)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl text-start text-sm font-semibold border ${d.isCanonical ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10' : 'border-transparent bg-gray-50 dark:bg-zinc-800/60'}`}>
                  <Globe className="w-4 h-4 text-gray-400 shrink-0" />
                  <bdi dir="ltr" className="flex-1 truncate font-mono">{d.domain}</bdi>
                  {busy === d.id ? <Loader2 className="w-4 h-4 animate-spin text-amber-500 shrink-0" /> : d.isCanonical && <Star className="w-4 h-4 text-amber-500 fill-current shrink-0" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {linking && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={(e) => e.target === e.currentTarget && setLinking(null)}>
          <div className="bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md max-h-[80dvh] flex flex-col pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-zinc-800">
              <div className="min-w-0">
                <p className="font-bold">{t('domains.link_title')}</p>
                <p className="text-xs text-gray-400 truncate"><bdi dir="ltr">{linking.domain}</bdi></p>
              </div>
              <button type="button" onClick={() => setLinking(null)} className="p-1.5 rounded-lg text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {pages.length === 0 ? <p className="text-center text-sm text-gray-400 py-8">{t('domains.no_pages')}</p> : pages.map((p) => (
                <button key={p.id} type="button" disabled={busy === linking.id} onClick={() => link(linking, p.id)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/60 text-start text-sm font-semibold disabled:opacity-50">
                  <LayoutTemplate className="w-4 h-4 text-purple-500 shrink-0" /><span className="flex-1 truncate"><bdi>{p.name}</bdi></span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={(e) => e.target === e.currentTarget && setSheet(false)}>
          <form onSubmit={add} className="bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md p-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between">
              <p className="font-bold">{t('domains.add_new')}</p>
              <button type="button" onClick={() => setSheet(false)} className="p-1.5 rounded-lg text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            {/* الخانة ومعها زر يكمّل إلى .mdstore.top بذكاء (يظهر حين يمكن الإكمال) */}
            <div dir="ltr" className="flex items-center gap-2 pe-1.5 bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-xl focus-within:border-indigo-400">
              <input autoFocus value={value} onChange={(e) => { setValue(e.target.value); setFixedFrom(null); }} placeholder="example.com" inputMode="url" autoCapitalize="none" autoCorrect="off"
                className="flex-1 min-w-0 px-3 py-3 bg-transparent text-base outline-none" />
              {/* 🔧 يعمل كمفتاح: ضغطة تُصلح إلى .mdstore.top، وضغطة ثانية تُرجع ما كُتب */}
              {(fixedFrom !== null || suggestSubdomain(value)) && (
                <button type="button" aria-pressed={fixedFrom !== null}
                  onClick={() => { if (fixedFrom !== null) { setValue(fixedFrom); setFixedFrom(null); } else { setFixedFrom(value); setValue(suggestSubdomain(value)); } }}
                  title={fixedFrom !== null ? fixedFrom : suggestSubdomain(value)} aria-label={fixedFrom !== null ? fixedFrom : suggestSubdomain(value)}
                  className={`shrink-0 w-9 h-9 flex items-center justify-center rounded-lg transition-colors ${fixedFrom !== null ? 'bg-indigo-600 text-white' : 'bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'}`}>
                  <Wrench className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-[11px] text-gray-400">{t('domains.add_hint')}</p>
            {/* لمن الدومين: المتجر أو صفحة هبوط */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-gray-500">{t('domains.target')}</p>
              <div className="grid grid-cols-2 gap-2">
                {[[false, t('domains.target_store')], [true, t('domains.target_page')]].map(([page, l]) => (
                  <button key={l} type="button" onClick={() => setToPage(page)} disabled={page && !pages.length}
                    className={`py-2.5 rounded-xl text-sm font-bold border disabled:opacity-40 ${toPage === page ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300' : 'border-gray-200 dark:border-zinc-800 text-gray-500'}`}>
                    {l}
                  </button>
                ))}
              </div>
              <p className={`text-xs font-bold pt-1 ${toPage ? 'text-gray-500' : 'text-gray-300 dark:text-zinc-600'}`}>{t('domains.tab_pages')}</p>
              <select value={pageId || pages[0]?.id || ''} onChange={(e) => setPageId(e.target.value)} disabled={!toPage || !pages.length}
                className="w-full px-4 py-3 bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-xl text-sm outline-none focus:border-indigo-400 disabled:opacity-40">
                {pages.length ? pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>) : <option value="">{t('domains.no_pages')}</option>}
              </select>
            </div>
            <button disabled={adding || !value.trim()} className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">
              {adding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{t('domains.add')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

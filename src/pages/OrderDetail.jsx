// صفحة طلب واحد: الزبون (اتصال/واتساب/نسخ)، العنوان، المنتجات، المبالغ، والحالة
import useConfirmationEnabled from '../lib/useConfirmationEnabled';
import { externalParts, isExternalLine } from '../lib/external-line';
import { groupOfferItems } from '../lib/offer-groups';
import { SourceBadge } from '../components/SourceBadge';
import { OrderNotesCard, ReasonSheet } from '../components/OrderNotes';
import { asksReason } from '../lib/order-notes';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Barcode, Check, Clock, Copy, Loader2, MapPin, MessageCircle, Pencil, Phone, PhoneCall, Printer, Receipt, Trash2, Truck, Undo2, UserPlus } from 'lucide-react';
import { printLabels } from '../lib/labels';
import { toast } from 'sonner';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { money, nextActions, paymentState, whatsappLink } from '../lib/orders';
import { NextStepCard, OrderStatusBadge, SendConfirmationSheet, ShipSheet, ShipStatusBadge, StatusSheet, timeAgo } from '../components/orders';
import { shipStatusInfo } from '../lib/shipping-status';
import { VariantParts } from '../components/inventory';
import { CustomerPickerSheet } from '../components/customers';
import { CustomerSignalCard } from '../components/CustomerSignal';

const QUEUE = ['pending', 'appl1', 'appl2', 'appl3', 'postponed'];
const actionBtn = 'flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold';
const box = 'rounded-2xl bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800/80 p-4';

// بيع بالدين (في المحل): المدفوع، المتبقي، سجل الدفعات، وتسجيل دفعة (جزئية أو كل الباقي)
function PaymentsCard({ order, canPay, onPaid }) {
  const { t, i18n } = useTranslation();
  const { storeId } = useAuth();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const { paid, remaining } = paymentState(order);
  const unpaid = order.status === 'unpaid';
  const pay = async (value) => {
    const a = Number(value);
    if (!(a > 0) || a > remaining) return toast.error(t('pos.amount_invalid'));
    setBusy(true);
    try {
      const { data } = await api.post(`/orders/${storeId}/pos/${order.id}/payments`, { amount: a });
      setAmount('');
      toast.success(data?.status === 'delivered' ? t('pos.settled') : t('pos.payment_saved'));
      onPaid(data);
    } catch (e) { toast.error(errorMessage(e, t('inventory.error'))); } finally { setBusy(false); }
  };
  return (
    <div className={`${box} space-y-3 ${unpaid ? 'border-orange-200 dark:border-orange-500/30' : ''}`}>
      <p className="font-bold flex items-center gap-2"><Clock className="w-4 h-4 text-orange-500" />{t('pos.payments')}</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-gray-50 dark:bg-zinc-950 p-2"><p className="text-[11px] text-gray-500">{t('pos.total')}</p><p className="font-bold text-sm" dir="ltr">{money(order.totalPrice)}</p></div>
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-2"><p className="text-[11px] text-emerald-700 dark:text-emerald-400">{t('pos.paid')}</p><p className="font-bold text-sm text-emerald-700 dark:text-emerald-400" dir="ltr">{money(paid)}</p></div>
        <div className="rounded-xl bg-orange-50 dark:bg-orange-500/10 p-2"><p className="text-[11px] text-orange-700 dark:text-orange-400">{t('pos.remaining')}</p><p className="font-black text-sm text-orange-700 dark:text-orange-400" dir="ltr">{money(remaining)}</p></div>
      </div>
      {(order.payments || []).length > 0 && (
        <div className="space-y-1">
          {order.payments.map((p, i) => (
            <div key={i} className="flex items-center justify-between text-xs text-gray-500">
              <span>{p.at ? new Date(p.at).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' }) : '—'}</span>
              <span className="font-bold text-gray-700 dark:text-zinc-300" dir="ltr">+{money(p.amount)} DA</span>
            </div>
          ))}
        </div>
      )}
      {unpaid && canPay && (
        <>
          <form onSubmit={(e) => { e.preventDefault(); pay(amount); }} className="flex gap-2">
            <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" inputMode="decimal" dir="ltr" min="0" placeholder={t('pos.amount')} className="flex-1 min-w-0 px-3 py-2.5 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl text-base outline-none focus:border-indigo-400" />
            <button disabled={busy || !amount} className="shrink-0 px-4 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">{t('pos.add_payment')}</button>
          </form>
          <button type="button" disabled={busy} onClick={() => pay(remaining)} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-60">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{t('pos.pay_all')} <bdi dir="ltr">{money(remaining)} DA</bdi>
          </button>
        </>
      )}
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-gray-500 dark:text-zinc-400">{label}</span>
      <span className="font-semibold text-end min-w-0">{children}</span>
    </div>
  );
}

export default function OrderDetail() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { can, storeId, token } = useAuth();
  const confirmationOn = useConfirmationEnabled(token); // شركات التأكيد تجريبية
  const [pickingClient, setPickingClient] = useState(false);
  const [order, setOrder] = useState(null);
  const [action, setAction] = useState(null); // 'confirm' | 'ship'
  const [recalling, setRecalling] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reasonFor, setReasonFor] = useState(null); // سبب اختياري بعد تغيير الحالة
  const [notesKey, setNotesKey] = useState(0);
  const [revealing, setRevealing] = useState(false);
  // طلب مخفي (حصة الخطة): كشفه بدفع ثمنه — بعد تأكيد التاجر
  const revealOne = async () => {
    if (!window.confirm(t('quota.confirm_reveal_one', { amount: Number(order.quotaFee || 0) }))) return;
    setRevealing(true);
    try { await api.post(`/subscription/my/order-quota/reveal/${order.id}`, {}); load(); } catch (e) { toast.error(errorMessage(e, t('quota.error'))); } finally { setRevealing(false); }
  };
  // حالة جديدة: تُحدَّث الصفحة، ويُعرض «السبب» إن كانت ملغى/مرتجع/مؤجل/لا يرد
  const statusChanged = (st, patch = null) => {
    const from = order?.status;
    setOrder((o) => ({ ...o, ...(patch || {}), status: st }));
    if (from !== st && asksReason(st)) setReasonFor({ orderId: order.id, from, to: st, name: patch?.customerName || order.customerName });
  };
  const [params] = useSearchParams();
  const scanned = params.get('scanned') === '1';
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => api.get(`/orders/get-one/${id}`)
    .then((r) => setOrder(r.data))
    .catch(() => { toast.error(t('orders.load_failed')); navigate('/orders'); }), [id, navigate, t]);
  useEffect(() => { load(); }, [load]);

  if (!order) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>;

  const items = order.items || [];
  const wa = whatsappLink(order.customerWhatsapp || order.customerPhone);
  // + الإضافات بكمية مستقلة (separate): سعرها × كميتها فوق سعر المنتج × كميته
  const subtotal = items.reduce((s, i) => s + Number(i.finalPrice || 0) * Number(i.quantity || 1) + (i.addons || []).reduce((t, a) => t + (a.separate ? Number(a.price || 0) * Number(a.qty || 1) : 0), 0), 0);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.customerPhone || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* المتصفح منع النسخ */ }
  };

  // نفس شروط أزرار القائمة في اللوحة
  const queue = QUEUE.includes(order.status);
  // بيع في المحل: لا شركة تأكيد ولا شحن
  const pos = order.platform === 'pos';
  // طلب مخفي (حصة الخطة): لا يُعدَّل ولا يُرسل ولا يُشحن ولا تتغير حالته حتى يُكشف
  const locked = !!order.customerHidden;
  const canSend = confirmationOn && can('order.manage') && !locked && queue && !order.confirmationCompanyId && !order.isDigital && !pos;
  const canRecall = can('order.manage') && order.confirmationCompanyId && (queue || order.status === 'cancelled');
  const canShip = can('order.manage') && !locked && !pos && order.status === 'confirmed' && !order.shippingTrackingId && !order.isDigital && !nextActions(order).some((a) => a.action === 'ship');
  // تعديل بيع المحل يفتح صفحة البيع: يحتاج «البيع في المحل»
  const canEdit = can(order.platform === 'pos' ? 'pos.sell' : 'order.manage') && !order.confirmationCompanyId && !locked;

  // طلب محل: ربط زبون من قائمة زبائن المتجر
  const setClient = async (c) => {
    setPickingClient(false);
    try {
      await api.patch(`/orders/${storeId}/pos/${order.id}/customer`, { clientId: c.id });
      setOrder((o) => ({ ...o, customerId: c.id, customerName: c.name, customerPhone: c.phone }));
      toast.success(t('orders.customer_set', { name: c.name }));
    } catch (e) {
      toast.error(errorMessage(e, t('orders.save_failed')));
    }
  };

  const recall = async () => {
    setRecalling(true);
    try {
      const { data } = await api.post(`/stores/${storeId}/confirmation/recall`, { orderIds: [order.id] });
      if (data?.recalled) { toast.success(t('orders.actions.recalled')); load(); } else toast.warning(t('orders.actions.not_recalled'));
    } catch (e) {
      toast.error(errorMessage(e, t('orders.save_failed')));
    } finally {
      setRecalling(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t('orders.confirm_delete'))) return;
    try {
      await api.delete(`/orders/${order.id}`);
      toast.success(t('orders.deleted'));
      navigate('/orders');
    } catch (e) {
      toast.error(errorMessage(e, t('orders.save_failed')));
    }
  };

  // سطر طلب عادي (بلا عرض) — نفس الشكل السابق
  // سطر بدون عرض: نفس صندوق العروض (الصورة والاسم والسعر، ثم الخيارات والكمية)
  const itemRow = (it) => (
    <div key={it.id} className="rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden">
      <div className="flex items-center gap-3 px-3 py-2.5 bg-gray-50 dark:bg-zinc-800/50">
        <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
          {it.product?.imagesProduct?.[0]?.imageUrl || it.external?.image
            ? <img src={it.product?.imagesProduct?.[0]?.imageUrl || it.external.image} alt="" className="w-full h-full object-cover" />
            : !it.productId && <Receipt className="w-5 h-5 text-gray-400" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black truncate"><bdi>{it.product?.name || it.title || '—'}</bdi></p>
          {!it.productId && !it.external && <p className="text-[11px] text-gray-400">{t('pos.service')}{it.cost != null && <> · {t('pos.service_cost')}: <bdi dir="ltr">{money(it.cost)}</bdi></>}</p>}
        </div>
        <p className="text-sm font-black shrink-0" dir="ltr">{money(Number(it.finalPrice || 0) * Number(it.quantity || 1))} DA</p>
      </div>
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="flex-1 min-w-0">
          {Array.isArray(it.variantDetail?.name) && it.variantDetail.name.length
            ? <VariantParts parts={it.variantDetail.name} className="text-sm font-semibold" />
            : isExternalLine(it) && externalParts(it.external).length
              ? <VariantParts parts={externalParts(it.external)} className="text-sm font-semibold" />
              : <p className="text-sm text-gray-400">—</p>}
          {it.addons?.length > 0 && <p className="text-[11px] text-gray-400 truncate">+ {it.addons.map((a) => `${a.name}${Number(a.qty) > 1 ? ` ×${a.qty}` : ''}`).join('، ')}</p>}
        </div>
        <p className="text-xs font-bold text-gray-500 shrink-0" dir="ltr">× {it.quantity}</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-xl mx-auto space-y-3 pb-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-gray-500"><ArrowRight className="w-4 h-4 ltr:rotate-180" />{t('product.back')}</button>
        <span className="flex flex-col items-center text-xs text-gray-400">
          {order.barcode && <span className="flex items-center gap-1 font-bold tracking-wider text-gray-600 dark:text-zinc-300" dir="ltr"><Barcode className="w-3.5 h-3.5" />{order.barcode}</span>}
          {order.createdAt && timeAgo(order.createdAt, i18n.language)}
        </span>
        {can('order.manage') && !order.confirmationCompanyId
          ? <button type="button" onClick={remove} className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 className="w-4 h-4" /></button>
          : <span className="w-8" />}
      </div>

      {/* الحالة — ثم سطر الشحن (رقم التتبع وأزراره) بعرض البطاقة حتى لا يتداخل مع الحالة */}
      <div className={`${box} space-y-2`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-gray-400">{t('orders.status_label')}</p>
            {order.confirmationCompany && (
              <p className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-1 truncate">
                <PhoneCall className="w-3.5 h-3.5 shrink-0" />{t('orders.at_company', { name: order.confirmationCompany.name })}
              </p>
            )}
          </div>
          <OrderStatusBadge order={order} onClick={can('order.manage') && !locked ? () => setSheet(true) : undefined} />
        </div>
        {order.shippingTrackingId && (
          <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 space-y-2">
            <p className="flex items-center gap-1.5 text-xs text-gray-500"><Truck className="w-3.5 h-3.5 shrink-0" /><span dir="ltr" className="font-semibold break-all">{order.shippingTrackingId}</span></p>
            <div className="flex flex-wrap gap-2">
              <PrintLabelButton storeId={storeId} orderId={order.id} />
              {can('order.manage') && ['confirmed', 'shipping'].includes(order.status) && <CancelShippingButton storeId={storeId} orderId={order.id} onDone={load} />}
            </div>
            {shipStatusInfo(order) && (
              <div className="space-y-1">
                <ShipStatusBadge order={order} />
                {shipStatusInfo(order).urgent && order.status === 'shipping' && (
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">{t('orders.ship_status.call_hint')}</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* الخطوة التالية */}
      {order.platform === 'pos' && (order.status === 'unpaid' || order.payments?.length > 0) && <PaymentsCard order={order} canPay={can('order.manage')} onPaid={(o) => setOrder((x) => ({ ...x, ...o }))} />}
      {can('order.manage') && !locked && <NextStepCard order={order} highlight={scanned} onShip={() => setAction('ship')} onChanged={(st) => statusChanged(st)} />}

      {/* من أين جاء الزبون */}
      {order.source?.channel && (
        <div className={`${box} flex flex-wrap items-center gap-2 text-sm`}>
          <span className="text-xs text-gray-500">{t('orders.source')}:</span>
          <SourceBadge source={order.source} />
          {[order.source.campaign, order.source.content, order.source.ref].filter(Boolean).map((x) => <span key={x} className="text-xs font-semibold">{x}</span>)}
        </div>
      )}

      {/* ملاحظات الطلب (المتجر والمؤكّدون) */}
      {order.platform !== 'pos' && <OrderNotesCard orderId={order.id} reloadKey={notesKey} />}

      {/* إجراءات */}
      {(canEdit || canSend || canRecall || canShip) && (
        // مثبّت تحت الشريط العلوي، بخلفية الشاشة نفسها (يبقى ظاهراً عند التمرير). الحشو 10px يفصله عن الشريط،
        // و-mx بنفس القدر يجعل الأزرار بعرض البطاقات تماماً.
        // زر وحيد في آخر سطر (عدد فردي) يأخذ العرض كاملاً — لا فراغ بجانبه
        <div className="sticky top-[3.5rem] z-20 -mx-[10px] p-[10px] bg-gray-50 dark:bg-zinc-950 border-0 grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2">
          {canEdit && <Link to={order.platform === 'pos' ? `/pos/${order.id}` : `/orders/${order.id}/edit`} className={`${actionBtn} bg-indigo-600 hover:bg-indigo-700 text-white border-0`}><Pencil className="w-4 h-4" />{t('orders.actions.edit')}</Link>}
          {canSend && <button type="button" onClick={() => setAction('confirm')} className={`${actionBtn} bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400`}><PhoneCall className="w-4 h-4" />{t('orders.actions.send_confirm')}</button>}
          {canRecall && <button type="button" disabled={recalling} onClick={recall} className={`${actionBtn} bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 disabled:opacity-60`}>{recalling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}{t('orders.actions.recall')}</button>}
          {canShip && <button type="button" onClick={() => setAction('ship')} className={`${actionBtn} bg-cyan-50 dark:bg-cyan-500/10 text-cyan-600 dark:text-cyan-400`}><Truck className="w-4 h-4" />{t('orders.actions.ship')}</button>}
        </div>
      )}

      {/* الزبون — طلب محل: إضافة زبون من القائمة أو تغييره */}
      {/* نفس الزبون: مكرر / تاريخ الزبون / نفس الجهاز — للمعلومة فقط */}
      {order.customerSignal && <CustomerSignalCard signal={order.customerSignal} />}
      {/* طلب تجربة (mdStore + 0551525354): لا يُحسب في حصة الخطة */}
      {order.quotaState === 'test' && (
        <div className="rounded-2xl border-2 border-gray-300 dark:border-zinc-600 bg-gray-50 dark:bg-zinc-800/60 px-4 py-3 text-sm font-bold text-gray-600 dark:text-zinc-300">🧪 {t('quota.test_order_hint')}</div>
      )}
      {order.customerHidden ? (
        <div className={`${box} space-y-2`}>
          <p className="font-bold">{t('quota.customer_hidden')}</p>
          <p className="text-xs text-rose-600 font-semibold">{t('quota.customer_hidden_hint')}</p>
          <div className="flex gap-2">
            <button type="button" disabled={revealing} onClick={revealOne} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold disabled:opacity-50">
              {revealing && <Loader2 className="w-4 h-4 animate-spin" />}{t('quota.reveal', { amount: Number(order.quotaFee || 0) })}
            </button>
            <Link to="/wallet" className="px-4 py-2 rounded-xl border border-gray-200 dark:border-zinc-700 text-sm font-bold">{t('nav.wallet', 'Wallet')}</Link>
          </div>
        </div>
      ) : <div className={`${box} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <p className="font-bold text-lg min-w-0 truncate"><bdi>{order.customerName || '—'}</bdi></p>
          {pos && can('pos.sell') && (
            <button type="button" onClick={() => setPickingClient(true)} className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-bold">
              <UserPlus className="w-4 h-4" />{order.customerPhone ? t('orders.change_customer') : t('orders.add_customer')}
            </button>
          )}
        </div>
        <p className="text-sm font-semibold -mt-2"><span dir="ltr">{order.customerPhone}</span></p>
        <div className="grid grid-cols-3 gap-2">
          <a href={`tel:${order.customerPhone}`} className="flex flex-col items-center gap-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold">
            <Phone className="w-5 h-5" />{t('orders.call')}
          </a>
          {wa ? (
            <a href={wa} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold">
              <MessageCircle className="w-5 h-5" />WhatsApp
            </a>
          ) : <span />}
          <button type="button" onClick={copy} className="flex flex-col items-center gap-1 py-2.5 rounded-xl bg-gray-100 dark:bg-zinc-800 text-xs font-bold">
            {copied ? <Check className="w-5 h-5 text-emerald-500" /> : <Copy className="w-5 h-5" />}{t('orders.copy')}
          </button>
        </div>
        {/* بيع في المحل: لا عنوان ولا توصيل */}
        {order.platform === 'pos' ? null : order.isDigital ? (
          order.customerEmail && <Row label="Email"><span dir="ltr">{order.customerEmail}</span></Row>
        ) : (
          <div className="flex items-start gap-2 text-sm text-gray-600 dark:text-zinc-300 bg-gray-50 dark:bg-zinc-950 rounded-xl p-3">
            <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-gray-400" />
            <div>
              <p className="font-semibold">{[order.customerWilaya?.ar_name, order.customerCommune?.ar_name].filter(Boolean).join(' — ') || '—'}</p>
              <p className="text-xs text-gray-400 mt-0.5">{order.typeShip === 'office' ? t('orders.ship_office') : t('orders.ship_home')}</p>
            </div>
          </div>
        )}
      </div>}

      {/* المنتجات */}
      <div className={`${box} space-y-3`}>
        {/* سطور العرض الواحد في صندوق: اسم العرض وسعره والمنتج وخيارات القطع */}
        {groupOfferItems(items).map((g) => g.type === 'item' ? itemRow(g.item) : (
          <div key={g.key} className="rounded-2xl border border-orange-200 dark:border-orange-500/30 overflow-hidden">
            <div className="flex items-center gap-3 px-3 py-2.5 bg-orange-50 dark:bg-orange-500/10">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 dark:bg-zinc-800 shrink-0">
                {g.product?.imagesProduct?.[0]?.imageUrl && <img src={g.product.imagesProduct[0].imageUrl} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-black text-orange-700 dark:text-orange-300 truncate"><bdi>{g.offer.name}</bdi>{g.boxes > 1 && <span dir="ltr"> ×{g.boxes}</span>}</p>
                <p className="text-xs text-gray-500 truncate"><bdi>{g.product?.name || '—'}</bdi></p>
              </div>
              <p className="text-sm font-black shrink-0" dir="ltr">{money(g.total)} DA</p>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-zinc-800">
              {g.items.map((it) => (
                <div key={it.id} className="flex items-center gap-2 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    {Array.isArray(it.variantDetail?.name) ? <VariantParts parts={it.variantDetail.name} className="text-sm font-semibold" /> : <p className="text-sm text-gray-400">—</p>}
                    {it.addons?.length > 0 && <p className="text-[11px] text-gray-400 truncate">+ {it.addons.map((a) => `${a.name}${Number(a.qty) > 1 ? ` ×${a.qty}` : ''}`).join('، ')}</p>}
                  </div>
                  <p className="text-xs font-bold text-gray-500 shrink-0" dir="ltr">× {it.quantity}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="border-t border-gray-100 dark:border-zinc-800 pt-3 space-y-1.5">
          <Row label={t('orders.subtotal')}><span dir="ltr">{money(subtotal)} DA</span></Row>
          {!order.isDigital && <Row label={t('orders.shipping_fee')}><span dir="ltr">{money(order.priceShip)} DA</span></Row>}
          <Row label={t('orders.total')}><span dir="ltr" className="text-lg font-black text-emerald-600 dark:text-emerald-400">{money(subtotal + (order.isDigital ? 0 : Number(order.priceShip || 0)))} DA</span></Row>
        </div>
      </div>

      {action === 'confirm' && <SendConfirmationSheet order={order} storeId={storeId} onClose={() => setAction(null)} onDone={() => { setAction(null); load(); }} />}
      {action === 'ship' && <ShipSheet order={order} storeId={storeId} onClose={() => setAction(null)} onDone={() => { setAction(null); load(); }} />}
      {sheet && <StatusSheet order={order} onClose={() => setSheet(false)} onChanged={(s, patch) => { setSheet(false); statusChanged(s, patch); }} />}
      {reasonFor && <ReasonSheet change={reasonFor} onClose={() => setReasonFor(null)} onSaved={() => setNotesKey((k) => k + 1)} />}
      {pickingClient && <CustomerPickerSheet storeId={storeId} onClose={() => setPickingClient(false)} onPick={setClient} />}
    </div>
  );
}

// ملصق الشحن (بوليصة بالباركود) للطلب المرفوع لشركة التوصيل
function PrintLabelButton({ storeId, orderId }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const print = async () => {
    setBusy(true);
    try {
      const { links } = await printLabels(storeId, [orderId]);
      if (!links.length) toast.error(t('orders.print_label_error'));
    } catch { toast.error(t('orders.print_label_error')); }
    finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={print} disabled={busy}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 dark:bg-zinc-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50">
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}{t('orders.print_label')}
    </button>
  );
}

// إلغاء الشحن (إنزال الطرد من شركة التوصيل) قبل أن يستلمه الموزّع — يعود الطلب «مؤكداً»
function CancelShippingButton({ storeId, orderId, onDone }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    if (!window.confirm(t('orders.cancel_ship_confirm'))) return;
    setBusy(true);
    try {
      await api.post(`/stores/${storeId}/shipping/orders/${orderId}/cancel`, {});
      toast.success(t('orders.cancel_ship_done'));
      onDone?.();
    } catch (e) { toast.error(`${t('orders.cancel_ship_error')} — ${errorMessage(e)}`); }
    finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={cancel} disabled={busy}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 text-xs font-bold whitespace-nowrap disabled:opacity-50">
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />}{t('orders.cancel_ship')}
    </button>
  );
}

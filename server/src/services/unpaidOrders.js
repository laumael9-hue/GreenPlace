const { waitUntil } = require('@vercel/functions');
const { supabaseAdmin } = require('../config/supabase');
const paymongoService = require('./paymongo');
const { releaseOrderStock } = require('./stock');
const { fetchIntent, markPaymentPaid } = require('./orderPayments');
const { createNotification } = require('./notifications');

// GCash/Maya orders hold stock from the moment they are placed. If the buyer never
// finishes paying, that stock must come back, or one abandoned checkout could make
// an item look sold out forever. Each payment attempt restarts the clock.
const UNPAID_HOLD_MINUTES = 30;
const holdExpiry = () => new Date(Date.now() + UNPAID_HOLD_MINUTES * 60 * 1000).toISOString();

// payment_method is a Postgres enum, which has no LIKE operator, so list the online
// methods explicitly (a LIKE filter errors and silently matches nothing).
const ONLINE_METHODS = ['paymongo_gcash', 'paymongo_maya', 'paymongo_card'];

const onlyUnpaidOnline = (query) => query
  .eq('status', 'pending')
  .in('payment_method', ONLINE_METHODS)
  .in('payment_status', ['pending', 'failed']);

// Cancel one unpaid online order and give its stock back.
// Asks PayMongo first: an order that was in fact paid is finalized instead.
// `expiredBefore` limits it to holds that ran out, checked again at the moment of cancelling
// so a buyer who just pressed Pay Now is left alone.
// Returns 'cancelled', 'paid', or 'skipped' (nothing changed).
const cancelUnpaidOnlineOrder = async (orderId, reason, { expiredBefore = null, notify = null } = {}) => {
  const { data: payment, error: paymentError } = await supabaseAdmin
    .from('payments')
    .select('id, paymongo_payment_id, status')
    .eq('order_id', orderId)
    .limit(1)
    .maybeSingle();
  if (paymentError) throw new Error(paymentError.message);

  const intent = await fetchIntent(payment);
  if (intent?.status === 'succeeded') {
    await markPaymentPaid(payment, orderId);
    return 'paid';
  }
  if (intent?.status === 'processing') return 'skipped';

  let claim = onlyUnpaidOnline(supabaseAdmin
    .from('orders')
    .update({
      status: 'cancelled',
      payment_status: 'failed',
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason,
    })
    .eq('id', orderId));
  if (expiredBefore) claim = claim.lt('stock_hold_expires_at', expiredBefore);
  const { data: cancelled } = await claim.select('id, buyer_id, order_number').maybeSingle();
  if (!cancelled) return 'skipped';

  await releaseOrderStock(orderId);

  if (intent?.status === 'awaiting_next_action') {
    try {
      await paymongoService.cancelPaymentIntent(intent.id);
    } catch (err) {
      // Refused: the buyer may have paid in the last second. Their money wins.
      const latest = await fetchIntent(payment).catch(() => null);
      if (latest?.status === 'succeeded') {
        await markPaymentPaid(payment, orderId);
        return 'paid';
      }
      console.error('Could not cancel PayMongo intent:', intent.id, err?.response?.data || err.message);
    }
  }

  await supabaseAdmin
    .from('payments')
    .update({ status: 'failed' })
    .eq('order_id', orderId)
    .eq('status', 'pending');

  if (notify && cancelled.buyer_id) {
    await createNotification({
      userId: cancelled.buyer_id,
      type: 'order',
      title: 'Order cancelled',
      body: notify(cancelled.order_number),
      data: { link: `/orders/${orderId}` },
    });
  }

  return 'cancelled';
};

// The buyer's unpaid online orders, with their items.
const findUnpaidOnlineOrders = async (userId) => {
  const { data, error } = await onlyUnpaidOnline(supabaseAdmin
    .from('orders')
    .select(`
      id, order_number, stock_reserved,
      items:order_items(listing_id, title, quantity),
      payments(id, paymongo_payment_id, status)
    `)
    .eq('buyer_id', userId))
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
};

// Stock the buyer's own unpaid orders are holding: Map of listing id -> { quantity, order_id }.
// To them it is still available, since checking out again replaces that order.
const heldByOrders = (orders) => {
  const held = new Map();
  for (const order of orders) {
    if (!order.stock_reserved) continue;
    for (const item of order.items || []) {
      const entry = held.get(item.listing_id) || { quantity: 0, order_id: order.id };
      entry.quantity += item.quantity;
      held.set(item.listing_id, entry);
    }
  }
  return held;
};

// For display and cart limits. Without it buyers just see the public number, so never fail on it.
const getOwnHeldStock = async (userId) => {
  try {
    return heldByOrders(await findUnpaidOnlineOrders(userId));
  } catch (err) {
    console.error('Own held stock lookup error:', err.message);
    return new Map();
  }
};

// ------------------------------------------------------------
// Cleanup sweep
// ------------------------------------------------------------

const SWEEP_LIMIT = 10;

const sweepStaleOrders = async () => {
  const now = new Date().toISOString();

  // 1. Unpaid online orders whose hold ran out
  const { data: stale, error } = await onlyUnpaidOnline(supabaseAdmin
    .from('orders')
    .select('id')
    .eq('stock_reserved', true)
    .lt('stock_hold_expires_at', now))
    .order('stock_hold_expires_at')
    .limit(SWEEP_LIMIT);
  if (error) console.error('Find stale online orders error:', error);

  await Promise.all((stale || []).map(async ({ id }) => {
    try {
      const outcome = await cancelUnpaidOnlineOrder(id, 'Payment not completed in time', {
        expiredBefore: now,
        notify: (number) => `Order ${number} was cancelled because payment was not completed within ${UNPAID_HOLD_MINUTES} minutes. The items are back in stock.`,
      });
      if (outcome !== 'skipped') return;
    } catch (err) {
      console.error('Could not expire order:', id, err?.response?.data || err.message);
    }
    // PayMongo could not say yet: look again in 5 minutes, and let other orders have a turn.
    await supabaseAdmin
      .from('orders')
      .update({ stock_hold_expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString() })
      .eq('id', id)
      .lt('stock_hold_expires_at', now);
  }));

  // 2. Cancelled orders that still hold stock because the release failed at the time.
  // The delay leaves alone a cancel whose refund is still being worked out.
  const { data: leftovers } = await supabaseAdmin
    .from('orders')
    .select('id')
    .eq('status', 'cancelled')
    .eq('stock_reserved', true)
    .lt('cancelled_at', new Date(Date.now() - 10 * 60 * 1000).toISOString())
    .limit(SWEEP_LIMIT);
  await Promise.all((leftovers || []).map(({ id }) => releaseOrderStock(id)));
};

// There is no cron on the serverless deploy, so busy endpoints start the sweep, at most once a
// minute per server instance. It runs in the background: shoppers never wait for it (or for
// PayMongo). waitUntil keeps the Vercel function alive until it is done.
let lastSweep = 0;
const startStaleOrderSweep = () => {
  if (Date.now() - lastSweep < 60 * 1000) return;
  lastSweep = Date.now();
  waitUntil(sweepStaleOrders().catch((err) => console.error('Stale order sweep error:', err)));
};

module.exports = {
  ONLINE_METHODS,
  holdExpiry,
  cancelUnpaidOnlineOrder,
  findUnpaidOnlineOrders,
  heldByOrders,
  getOwnHeldStock,
  sweepStaleOrders,
  startStaleOrderSweep,
};

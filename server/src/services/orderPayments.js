const { supabaseAdmin } = require('../config/supabase');
const paymongoService = require('./paymongo');
const { createNotification, getOrderImage, notifyBusinessNewOrder } = require('./notifications');
const { reserveOrderStock, releaseOrderStock } = require('./stock');

const UNPAID = ['pending', 'failed'];

// Record a received payment on its order (shared by webhook, status polling and cleanup).
// Atomic guard: only the caller that flips payment_status to 'paid' runs the side effects.
const finalizePaidOrder = async (orderId) => {
  const claim = (updates) => supabaseAdmin
    .from('orders')
    .update({ payment_status: 'paid', ...updates })
    .eq('id', orderId)
    .in('payment_status', UNPAID);

  // Paying confirms an order that was waiting for payment...
  let { data: order } = await claim({
    status: 'confirmed',
    confirmed_at: new Date().toISOString(),
    cancelled_at: null,
    cancellation_reason: null,
  }).in('status', ['pending', 'cancelled']).select('id, buyer_id').maybeSingle();
  const newlyConfirmed = !!order;

  // ...but never moves one the shop is already processing or has completed backwards.
  if (!order) {
    ({ data: order } = await claim({}).select('id, buyer_id').maybeSingle());
  }
  if (!order) return false;

  // Normally the order already holds its stock. If it was released (payment failed or expired
  // first), money is now received, so take it back and never refuse.
  try {
    await reserveOrderStock(orderId, { force: true });
  } catch (err) {
    console.error('Paid order could not take its stock:', orderId, err.message);
  }

  const { data: orderItems } = await supabaseAdmin
    .from('order_items')
    .select('listing_id')
    .eq('order_id', orderId);

  if (orderItems) {
    await supabaseAdmin
      .from('cart_items')
      .delete()
      .eq('user_id', order.buyer_id)
      .in('listing_id', orderItems.map((i) => i.listing_id));
  }

  await createNotification({
    userId: order.buyer_id,
    type: 'order',
    title: 'Payment received',
    body: newlyConfirmed
      ? 'Your payment has been received and your order is confirmed.'
      : 'Your payment has been received.',
    data: { link: `/orders/${orderId}`, image: await getOrderImage(orderId) },
  });
  if (newlyConfirmed) await notifyBusinessNewOrder(orderId);

  return true;
};

const markPaymentPaid = async (payment, orderId) => {
  await supabaseAdmin
    .from('payments')
    .update({ status: 'paid', paid_at: new Date().toISOString() })
    .eq('id', payment.id);
  await finalizePaidOrder(orderId);
};

// Record a failed attempt and put the items back on sale. Only acts if the row still points
// at this same attempt, so late news about an old one cannot fail a newer payment.
const markPaymentFailed = async (payment, orderId) => {
  let query = supabaseAdmin
    .from('payments')
    .update({ status: 'failed' })
    .eq('id', payment.id)
    .eq('status', 'pending');
  query = payment.paymongo_payment_id
    ? query.eq('paymongo_payment_id', payment.paymongo_payment_id)
    : query.is('paymongo_payment_id', null);
  const { data: claimed } = await query.select('id').maybeSingle();
  if (!claimed) return false;

  await supabaseAdmin
    .from('orders')
    .update({ payment_status: 'failed' })
    .eq('id', orderId)
    .eq('payment_status', 'pending');
  await releaseOrderStock(orderId);
  return true;
};

// The order's PayMongo intent as it is right now, or null if there is none.
// Throws when PayMongo cannot be asked: callers must not assume "unpaid".
const fetchIntent = async (payment) => {
  if (!payment?.paymongo_payment_id) return null;
  try {
    return await paymongoService.retrievePaymentIntent(payment.paymongo_payment_id);
  } catch (err) {
    if (err?.response?.status === 404) return null;
    throw err;
  }
};

// If the buyer has in fact paid, finalize the order and return true.
const settleIfPaid = async (payment, orderId) => {
  const intent = await fetchIntent(payment);
  if (intent?.status !== 'succeeded') return false;
  await markPaymentPaid(payment, orderId);
  return true;
};

// Ask PayMongo about a pending payment and record the outcome.
const checkPendingPaymentStatus = async (payment, orderId) => {
  if (!payment || !payment.paymongo_payment_id || payment.status !== 'pending') {
    return { payment, updated: false };
  }

  try {
    const intent = await fetchIntent(payment);

    if (intent?.status === 'succeeded') {
      await markPaymentPaid(payment, orderId);
      payment.status = 'paid';
      const { data: order } = await supabaseAdmin
        .from('orders').select('status').eq('id', orderId).maybeSingle();
      return { payment, updated: true, payment_status: 'paid', order_status: order?.status || null };
    }

    if (intent?.status === 'awaiting_payment_method' || intent?.status === 'cancelled') {
      if (await markPaymentFailed(payment, orderId)) {
        payment.status = 'failed';
        return { payment, updated: true, payment_status: 'failed', order_status: null };
      }
    }
  } catch (err) {
    console.error('Failed to check intent status:', err.message);
  }

  return { payment, updated: false };
};

module.exports = {
  finalizePaidOrder,
  markPaymentPaid,
  markPaymentFailed,
  fetchIntent,
  settleIfPaid,
  checkPendingPaymentStatus,
};

const { supabaseAdmin } = require('../config/supabase');
const paymongoService = require('./paymongo');
const { releaseOrderStock } = require('./stock');
const { ONLINE_METHODS, cancelUnpaidOnlineOrder } = require('./unpaidOrders');

const OPEN_ORDER_STATUSES = ['pending', 'confirmed', 'processing'];

// Cancel one open order: close its PayMongo page if unpaid, refund it if paid, give the stock back.
// `order` needs id, status, payment_method and payment_status.
// Returns 'cancelled', or why it was not cancelled (the order is then left as it was):
//   'unreachable'   PayMongo could not be asked whether it was paid
//   'busy'          the payment is still processing, or the order just changed
//   'refund_failed' PayMongo refused the refund
// or 'refund_not_recorded': cancelled and refunded, but saving the refund failed.
const cancelOpenOrder = async ({ id, ...order }, reason) => {
  // An unpaid online order may still have a payment page open. Ask PayMongo first (the
  // buyer may already have paid), then cancel the order and close that page.
  if (order.status === 'pending' && ONLINE_METHODS.includes(order.payment_method)
    && ['pending', 'failed'].includes(order.payment_status)) {
    let outcome;
    try {
      outcome = await cancelUnpaidOnlineOrder(id, reason);
    } catch (err) {
      console.error('Could not cancel unpaid order:', id, err?.response?.data || err.message);
      return 'unreachable';
    }
    if (outcome === 'cancelled') return 'cancelled';
    if (outcome === 'skipped') return 'busy';

    // It turned out to be paid: carry on below as a paid order, which refunds the buyer.
    const { data: paidOrder } = await supabaseAdmin
      .from('orders')
      .select('status, payment_status')
      .eq('id', id)
      .single();
    Object.assign(order, paidOrder);
  }

  // Claim the cancellation atomically: only the request that flips the status from what we
  // read proceeds to refund/restock, so racing cancels cannot refund or restock twice.
  const { data: claimedOrder } = await supabaseAdmin
    .from('orders')
    .update({
      status: 'cancelled',
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason,
    })
    .eq('id', id)
    .eq('status', order.status)
    .select('id')
    .maybeSingle();
  if (!claimedOrder) return 'busy';

  // Paid PayMongo orders: refund the captured payment before cancelling
  const needsRefund = order.payment_method !== 'cash_on_pickup' && order.payment_status === 'paid';
  if (needsRefund) {
    const { data: payment } = await supabaseAdmin
      .from('payments')
      .select('paymongo_payment_id, amount')
      .eq('order_id', id)
      .maybeSingle();

    if (payment?.paymongo_payment_id) {
      try {
        await paymongoService.refundPayment(
          payment.paymongo_payment_id,
          Math.round(parseFloat(payment.amount) * 100),
          'requested_by_customer'
        );
      } catch (refundErr) {
        console.error('PayMongo refund on cancel failed:', refundErr?.response?.data || refundErr.message);
        // Give the claim back so the order stays cancellable
        await supabaseAdmin
          .from('orders')
          .update({ status: order.status, cancelled_at: null, cancellation_reason: null })
          .eq('id', id);
        return 'refund_failed';
      }
    }

    // Record the refund on the order (status was already set by the claim above)
    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({ payment_status: 'refunded', refund_status: 'refunded', refunded_at: new Date().toISOString() })
      .eq('id', id);
    if (updateError) {
      console.error('Cancel order refund-record error:', updateError);
      return 'refund_not_recorded';
    }
  }

  // Give back the stock this order holds (no-op if it was not holding any)
  await releaseOrderStock(id);

  // Update payment status
  if (needsRefund) {
    await supabaseAdmin.from('payments').update({ status: 'refunded' }).eq('order_id', id);
  } else if (order.payment_method === 'cash_on_pickup') {
    await supabaseAdmin
      .from('payments')
      .update({ status: 'refunded' })
      .eq('order_id', id)
      .eq('method', 'cash_on_pickup');
  }

  return 'cancelled';
};

// Cancel every open order a user is part of, as buyer or as seller, before their account goes.
// Returns how many could not be cancelled. Those keep their state, so it is safe to run again.
const cancelUserOpenOrders = async (userId) => {
  const openOrders = async (column, values) => {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('id, status, payment_method, payment_status')
      .in(column, values)
      .in('status', OPEN_ORDER_STATUSES);
    if (error) throw new Error(error.message);
    return data;
  };

  const { data: businesses, error } = await supabaseAdmin
    .from('businesses')
    .select('id')
    .eq('owner_id', userId);
  if (error) throw new Error(error.message);

  let failed = 0;
  const cancelAll = async (orders, reason) => {
    for (const order of orders) {
      if (await cancelOpenOrder(order, reason) !== 'cancelled') failed++;
    }
  };
  await cancelAll(await openOrders('buyer_id', [userId]), 'Account deleted');
  if (businesses.length > 0) {
    await cancelAll(await openOrders('business_id', businesses.map((b) => b.id)), 'Seller account deleted');
  }
  return failed;
};

module.exports = { OPEN_ORDER_STATUSES, cancelOpenOrder, cancelUserOpenOrders };

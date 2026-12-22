const { supabaseAdmin } = require('../config/supabase');

// All stock changes run inside Postgres functions (migration 034), so each one either
// happens completely or not at all, and two requests can never take or return the same
// unit twice. `orders.stock_reserved` says whether an order currently holds its items.

const callOnce = async (fn, args) => {
  const { data, error } = await supabaseAdmin.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
};

// Giving stock back must not break the cancel/refund that triggered it: retry once, then log.
const callSafely = async (fn, args) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await callOnce(fn, args);
    } catch (err) {
      if (attempt === 2) {
        console.error('Stock release failed:', err.message, JSON.stringify(args));
        return null;
      }
    }
  }
};

const toItems = (items) => items.map((i) => ({ listing_id: i.listingId, quantity: i.quantity }));

// Take stock for an existing order that is not holding any. Returns false (nothing changed)
// when an item is inactive or short. Throws if the database could not do it.
// force=true is for money already received: never refuse, clamp at 0.
const reserveOrderStock = (orderId, { force = false } = {}) =>
  callOnce('reserve_order_stock', { p_order_id: orderId, p_force: force });

// Give back the stock an order holds (cancel, refund, failed/expired payment). On a database
// error the order keeps its flag, and the sweep in unpaidOrders.js tries again later.
const releaseOrderStock = async (orderId) =>
  (await callSafely('release_order_stock', { p_order_id: orderId })) === true;

// Take stock for items that are about to become an order: [{ listingId, quantity }].
// `replacesOrderIds` are the buyer's own unpaid orders whose stock moves over to this one.
// Returns null on success, or the id of the first unavailable listing (nothing changed).
const reserveCheckoutStock = (items, replacesOrderIds = []) =>
  callOnce('reserve_checkout_stock', { p_items: toItems(items), p_replaces: replacesOrderIds });

// Undo reserveCheckoutStock for items that did not end up in an order.
const releaseCheckoutStock = async (items) => {
  if (items.length > 0) await callSafely('release_checkout_stock', { p_items: toItems(items) });
};

module.exports = { reserveOrderStock, releaseOrderStock, reserveCheckoutStock, releaseCheckoutStock };

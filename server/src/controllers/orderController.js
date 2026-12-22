const { supabaseAdmin } = require('../config/supabase');
const paymongoService = require('../services/paymongo');
const { checkPendingPaymentStatus, settleIfPaid } = require('../services/orderPayments');
const { createNotification, getOrderImage, notifyBusinessNewOrder } = require('../services/notifications');
const { reserveCheckoutStock, releaseCheckoutStock, releaseOrderStock } = require('../services/stock');
const {
  ONLINE_METHODS, holdExpiry, cancelUnpaidOnlineOrder, findUnpaidOnlineOrders, heldByOrders, startStaleOrderSweep,
} = require('../services/unpaidOrders');
const crypto = require('crypto');

// ============================================================
// UTILITY: Generate Order Number
// ============================================================

const generateOrderNumber = () => {
  const date = new Date();
  const datePart = date.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `GP-${datePart}-${randomPart}`;
};

// ============================================================
// CHECKOUT: Create order from cart items
// ============================================================

const checkout = async (req, res) => {
  try {
    const userId = req.user.id;
    const { cartItemIds, notes, paymentMethod = 'cash_on_pickup', preferredPickupDate, preferredPickupTime } = req.body;

    if (!cartItemIds || !Array.isArray(cartItemIds) || cartItemIds.length === 0) {
      return res.status(400).json({ error: 'At least one cart item is required' });
    }

    const validPaymentMethods = ['cash_on_pickup', 'paymongo_gcash', 'paymongo_maya', 'paymongo_card'];
    if (!validPaymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ error: 'Invalid payment method' });
    }

    if (!preferredPickupDate) {
      return res.status(400).json({ error: 'Preferred pickup date is required' });
    }

    const validPickupTimes = ['morning', 'afternoon', 'evening'];
    if (preferredPickupTime && !validPickupTimes.includes(preferredPickupTime)) {
      return res.status(400).json({ error: 'Invalid pickup time. Must be "morning" or "afternoon"' });
    }

    startStaleOrderSweep();

    // Fetch cart items with listing details
    const { data: cartItems, error: cartError } = await supabaseAdmin
      .from('cart_items')
      .select(`
        id, quantity,
        listing:listings(
          id, title, price, quantity_available, status, seller_id, business_id,
          seller:profiles(id, first_name, last_name)
        )
      `)
      .eq('user_id', userId)
      .in('id', cartItemIds);

    if (cartError) {
      return res.status(400).json({ error: cartError.message });
    }

    if (!cartItems || cartItems.length === 0) {
      return res.status(404).json({ error: 'Cart items not found' });
    }

    // This buyer's earlier unpaid online orders for the same items (e.g. after a declined GCash
    // payment) are replaced by this one, so they do not pile up as duplicates in My Orders.
    // They are only cancelled at the very end: a checkout that fails leaves them as they were.
    const listingIds = cartItems.map((item) => item.listing?.id).filter(Boolean);
    const earlierOrders = (await findUnpaidOnlineOrders(userId))
      .filter((order) => order.items.some((item) => listingIds.includes(item.listing_id)));

    const replacedOrders = [];
    for (const order of earlierOrders) {
      try {
        const paid = await Promise.all(order.payments.map((payment) => settleIfPaid(payment, order.id)));
        if (paid.includes(true)) {
          return res.status(409).json({
            error: `Your earlier order ${order.order_number} for these items has already been paid. You can find it in My Orders.`,
          });
        }
        replacedOrders.push(order);
      } catch (err) {
        // PayMongo cannot say whether it was paid: leave that order alone and carry on.
        console.error('Could not check earlier order:', order.id, err?.response?.data || err.message);
      }
    }

    // Validate all items are available. Stock held by the orders being replaced counts too.
    const ownHeld = heldByOrders(replacedOrders);
    const unavailableItems = cartItems.filter(item =>
      !item.listing || item.listing.status !== 'active'
      || item.quantity > item.listing.quantity_available + (ownHeld.get(item.listing.id)?.quantity || 0)
    );

    if (unavailableItems.length > 0) {
      const titles = unavailableItems.map(i => i.listing?.title || 'Unknown item');
      return res.status(400).json({
        error: `Some items are no longer available: ${titles.join(', ')}`
      });
    }

    // Group items by business_id (one order per business)
    const businessGroups = {};
    cartItems.forEach(item => {
      const businessId = item.listing.business_id || 'individual';
      if (!businessGroups[businessId]) {
        businessGroups[businessId] = [];
      }
      businessGroups[businessId].push(item);
    });

    // Every order holds its stock from the moment it is placed (cash and online alike), so the
    // last unit can never be sold twice. Online orders give it back if payment fails or is not
    // finished within the hold window (see services/unpaidOrders.js). Undo on any failure here.
    const reserved = cartItems.map((item) => ({ listingId: item.listing.id, quantity: item.quantity }));
    const releaseReserved = () => releaseCheckoutStock(reserved.splice(0));
    const shortListingId = await reserveCheckoutStock(reserved, replacedOrders.map((order) => order.id));
    if (shortListingId) {
      const title = cartItems.find((item) => item.listing.id === shortListingId)?.listing.title;
      return res.status(400).json({ error: `Some items are no longer available: ${title}` });
    }

    const createdOrders = [];

    for (const [businessId, items] of Object.entries(businessGroups)) {
      // Fetch business address for pickup
      let pickupAddress = null;
      let pickupLatitude = null;
      let pickupLongitude = null;
      if (businessId !== 'individual') {
        const { data: business } = await supabaseAdmin
          .from('businesses')
          .select('address, latitude, longitude')
          .eq('id', businessId)
          .single();
        if (business) {
          pickupAddress = business.address;
          pickupLatitude = business.latitude;
          pickupLongitude = business.longitude;
        }
      }

      // Calculate totals
      let subtotal = 0;
      const orderItems = items.map(item => {
        const itemTotal = parseFloat(item.listing.price) * item.quantity;
        subtotal += itemTotal;
        return {
          listing_id: item.listing.id,
          seller_id: item.listing.seller_id,
          title: item.listing.title,
          price: parseFloat(item.listing.price),
          quantity: item.quantity,
          total: Math.round(itemTotal * 100) / 100,
        };
      });

      subtotal = Math.round(subtotal * 100) / 100;
      const total = subtotal; // No shipping for Cash on Pickup

      // Create order
      const orderNumber = generateOrderNumber();
      const { data: order, error: orderError } = await supabaseAdmin
        .from('orders')
        .insert({
          buyer_id: userId,
          business_id: businessId === 'individual' ? null : businessId,
          order_number: orderNumber,
          status: 'pending',
          subtotal,
          shipping_fee: 0,
          total,
          payment_method: paymentMethod,
          payment_status: 'pending',
          stock_reserved: true,
          stock_hold_expires_at: holdExpiry(),
          pickup_address: pickupAddress,
          pickup_latitude: pickupLatitude,
          pickup_longitude: pickupLongitude,
          preferred_pickup_date: preferredPickupDate,
          preferred_pickup_time: preferredPickupTime || 'morning',
          notes: notes || null,
        })
        .select()
        .single();

      if (orderError) {
        console.error('Create order error:', orderError);
        await releaseReserved();
        return res.status(400).json({ error: 'Failed to create order' });
      }

      // Create order items
      const orderItemsWithOrderId = orderItems.map(item => ({
        ...item,
        order_id: order.id,
      }));

      const { error: itemsError } = await supabaseAdmin
        .from('order_items')
        .insert(orderItemsWithOrderId);

      if (itemsError) {
        console.error('Create order items error:', itemsError);
        await releaseReserved();
        return res.status(400).json({ error: 'Failed to create order items' });
      }

      // Remove from cart for cash orders. Online orders keep the cart until paid so the buyer can retry.
      if (paymentMethod === 'cash_on_pickup') {
        const cartItemIdsForOrder = items.map(i => i.id);
        await supabaseAdmin
          .from('cart_items')
          .delete()
          .in('id', cartItemIdsForOrder);
      }

      // Create payment record
      if (paymentMethod === 'cash_on_pickup') {
        await supabaseAdmin
          .from('payments')
          .insert({
            order_id: order.id,
            amount: total,
            method: 'cash_on_pickup',
            status: 'pending',
          });
      } else {
        await supabaseAdmin
          .from('payments')
          .insert({
            order_id: order.id,
            amount: total,
            method: paymentMethod,
            status: 'pending',
          });
      }

      if (paymentMethod === 'cash_on_pickup') {
        await notifyBusinessNewOrder(order.id);
      }

      createdOrders.push(order);
      // This group's reservation now belongs to a real order; keep it out of rollbacks.
      for (const item of items) {
        const idx = reserved.findIndex((r) => r.listingId === item.listing.id);
        if (idx !== -1) reserved.splice(idx, 1);
      }
    }

    // The new order exists: now retire the ones it replaces.
    for (const order of replacedOrders) {
      const leftOut = order.items.filter((item) => !listingIds.includes(item.listing_id)).map((item) => item.title);
      try {
        await cancelUnpaidOnlineOrder(order.id, 'Replaced by a new checkout', {
          notify: leftOut.length === 0 ? null : (number) =>
            `Order ${number} was replaced by your new checkout. It also had: ${leftOut.join(', ')}. Order those again if you still want them.`,
        });
      } catch (err) {
        console.error('Could not cancel replaced order:', order.id, err?.response?.data || err.message);
      }
    }

    const isPayMongo = paymentMethod !== 'cash_on_pickup';

    res.status(201).json({
      message: 'Order(s) placed successfully',
      orders: createdOrders,
      requiresPayment: isPayMongo,
    });
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Failed to process checkout' });
  }
};

// ============================================================
// WALK-IN ORDER: Business creates order for walk-in guest
// ============================================================

const createWalkInOrder = async (req, res) => {
  try {
    const userId = req.user.id;
    const { guestName, guestPhone, items, notes, paymentMethod = 'cash_on_pickup' } = req.body;

    if (!guestName || !guestName.trim()) {
      return res.status(400).json({ error: 'Guest name is required' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one item is required' });
    }

    const validPaymentMethods = ['cash_on_pickup', 'paymongo_gcash', 'paymongo_maya', 'paymongo_card'];
    if (!validPaymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ error: 'Invalid payment method' });
    }

    // Get business for this user
    const { data: business } = await supabaseAdmin
      .from('businesses')
      .select('id, address, latitude, longitude')
      .eq('owner_id', userId)
      .single();

    if (!business) {
      return res.status(404).json({ error: 'Business not found' });
    }

    const badItem = items.find(i => !i || !i.listingId || !Number.isInteger(i.quantity) || i.quantity < 1);
    if (badItem) {
      return res.status(400).json({ error: 'Each item needs a listing and a whole-number quantity of at least 1' });
    }
    if (new Set(items.map(i => i.listingId)).size !== items.length) {
      return res.status(400).json({ error: 'Each listing may appear only once; combine quantities instead' });
    }

    // Look up listings directly
    const listingIds = items.map(i => i.listingId);
    const { data: listings, error: listingsError } = await supabaseAdmin
      .from('listings')
      .select('id, title, price, quantity_available, status, seller_id, business_id')
      .in('id', listingIds);

    if (listingsError) {
      console.error('Walk-in listing lookup error:', listingsError);
      return res.status(400).json({ error: 'Invalid items' });
    }

    // Validate all items
    const listingsMap = {};
    (listings || []).forEach(l => { listingsMap[l.id] = l; });

    // A business can only ring up its own listings
    const unavailableItems = items.filter(i => {
      const listing = listingsMap[i.listingId];
      const isOwn = listing && (listing.seller_id === userId || listing.business_id === business.id);
      return !listing || !isOwn || listing.status !== 'active' || i.quantity > listing.quantity_available;
    });

    if (unavailableItems.length > 0) {
      const titles = unavailableItems.map(i => listingsMap[i.listingId]?.title || 'Unknown');
      return res.status(400).json({ error: `Some items are unavailable: ${titles.join(', ')}` });
    }

    // Reserve stock atomically before the order exists; undo if anything below fails.
    const reservedItems = items.map((i) => ({ listingId: i.listingId, quantity: i.quantity }));
    const releaseReserved = () => releaseCheckoutStock(reservedItems.splice(0));
    const shortListingId = await reserveCheckoutStock(reservedItems);
    if (shortListingId) {
      return res.status(400).json({ error: `Some items are unavailable: ${listingsMap[shortListingId]?.title || 'Unknown'}` });
    }

    // Build order items
    let subtotal = 0;
    const orderItems = items.map(i => {
      const listing = listingsMap[i.listingId];
      const itemTotal = parseFloat(listing.price) * i.quantity;
      subtotal += itemTotal;
      return {
        listing_id: listing.id,
        seller_id: listing.seller_id,
        title: listing.title,
        price: parseFloat(listing.price),
        quantity: i.quantity,
        total: Math.round(itemTotal * 100) / 100,
      };
    });

    subtotal = Math.round(subtotal * 100) / 100;
    const total = subtotal;

    // Create order
    const orderNumber = generateOrderNumber();
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert({
        buyer_id: null,
        business_id: business.id,
        order_number: orderNumber,
        status: 'completed',
        subtotal,
        shipping_fee: 0,
        total,
        payment_method: paymentMethod,
        payment_status: 'paid',
        stock_reserved: true,
        pickup_address: business.address,
        pickup_latitude: business.latitude,
        pickup_longitude: business.longitude,
        completed_at: new Date().toISOString(),
        notes: notes || null,
        guest_name: guestName.trim(),
        guest_phone: guestPhone?.trim() || null,
      })
      .select()
      .single();

    if (orderError) {
      console.error('Create walk-in order error:', orderError);
      await releaseReserved();
      return res.status(400).json({ error: 'Failed to create order' });
    }

    // Create order items
    const orderItemsWithOrderId = orderItems.map(item => ({
      ...item,
      order_id: order.id,
    }));

    const { error: itemsError } = await supabaseAdmin
      .from('order_items')
      .insert(orderItemsWithOrderId);

    if (itemsError) {
      console.error('Create walk-in order items error:', itemsError);
      await releaseReserved();
      return res.status(400).json({ error: 'Failed to create order items' });
    }

    // Create payment record
    await supabaseAdmin
      .from('payments')
      .insert({
        order_id: order.id,
        amount: total,
        method: paymentMethod,
        status: 'paid',
        paid_at: new Date().toISOString(),
      });

    res.status(201).json({
      message: 'Walk-in order created successfully',
      order,
    });
  } catch (err) {
    console.error('Create walk-in order error:', err);
    res.status(500).json({ error: 'Failed to create walk-in order' });
  }
};

// ============================================================
// GET ORDERS: Buyer's order history
// ============================================================

const getOrders = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 10, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = supabaseAdmin
      .from('orders')
      .select(`
        id, order_number, status, subtotal, shipping_fee, total,
        payment_method, payment_status, pickup_address,
        preferred_pickup_date, preferred_pickup_time,
        confirmed_at, completed_at, cancelled_at, created_at,
        refund_status,
        business:businesses(id, name, slug, logo_url),
        items:order_items(id, listing_id, title, price, quantity, total)
      `, { count: 'exact' })
      .eq('buyer_id', userId)
      .order('created_at', { ascending: false });

    if (status === 'refunded') {
      query = query.eq('refund_status', 'refunded');
    } else if (status === 'cancelled') {
      query = query.eq('status', 'cancelled').eq('refund_status', 'none');
    } else if (status) {
      query = query.eq('status', status);
    }

    query = query.range(offset, offset + parseInt(limit) - 1);

    const { data: orders, count, error } = await query;

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    // Auto-check pending PayMongo payments
    const pendingOrders = (orders || []).filter(
      o => o.payment_status === 'pending' && o.payment_method?.startsWith('paymongo_')
    );

    if (pendingOrders.length > 0) {
      const checks = await Promise.all(
        pendingOrders.map(async (order) => {
          const { data: payment } = await supabaseAdmin
            .from('payments')
            .select('id, paymongo_payment_id, amount, method, status, paid_at')
            .eq('order_id', order.id)
            .single();

          return checkPendingPaymentStatus(payment, order.id)
            .then(result => ({ orderId: order.id, ...result }));
        })
      );

      for (const check of checks) {
        if (check.updated) {
          const order = orders.find(o => o.id === check.orderId);
          if (order) {
            order.payment_status = check.payment_status;
            if (check.order_status) order.status = check.order_status;
          }
        }
      }
    }

    // Fetch listing images for all items
    const listingIds = [...new Set(
      (orders || []).flatMap(o => o.items?.map(i => i.listing_id).filter(Boolean) || [])
    )];

    let imagesMap = {};
    if (listingIds.length > 0) {
      const { data: images } = await supabaseAdmin
        .from('listing_images')
        .select('listing_id, image_url, is_primary, sort_order')
        .in('listing_id', listingIds);

      if (images) {
        images.forEach(img => {
          if (!imagesMap[img.listing_id]) imagesMap[img.listing_id] = [];
          imagesMap[img.listing_id].push(img);
        });
      }
    }

    // Attach primary image to each item
    const ordersWithImages = (orders || []).map(order => ({
      ...order,
      items: (order.items || []).map(item => {
        const imgs = imagesMap[item.listing_id] || [];
        const primaryImage = imgs.find(i => i.is_primary)?.image_url
          || imgs.sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url
          || null;
        return { ...item, listing_image: primaryImage };
      }),
    }));

    const total = count || 0;
    const pages = Math.ceil(total / parseInt(limit));

    res.json({
      orders: ordersWithImages,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages,
      },
    });
  } catch (err) {
    console.error('Get orders error:', err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
};

// ============================================================
// GET ORDER BY ID
// ============================================================

const getOrderById = async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.profile?.role;
    const { id } = req.params;

    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select(`
        id, order_number, status, subtotal, shipping_fee, total,
        payment_method, payment_status, pickup_address,
        pickup_latitude, pickup_longitude, notes,
        preferred_pickup_date, preferred_pickup_time,
        confirmed_at, completed_at, cancelled_at, cancellation_reason,
        refund_status, refund_reason, refund_requested_at, refunded_at,
        created_at, updated_at,
        buyer_id, business_id, guest_name, guest_phone
      `)
      .eq('id', id)
      .single();

    if (error) {
      // PGRST116 = no row; 22P02 = malformed uuid. Neither should leak database text.
      if (error.code === 'PGRST116' || error.code === '22P02') {
        return res.status(404).json({ error: 'Order not found' });
      }
      console.error('Get order query error:', error);
      return res.status(500).json({ error: 'Failed to fetch order' });
    }
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Fetch the real buyer profile (buyer_id FK → profiles ON DELETE CASCADE)
    let buyer = null;
    if (order.buyer_id) {
      const { data: buyerProfile } = await supabaseAdmin
        .from('profiles')
        .select('id, first_name, last_name, phone, avatar_url')
        .eq('id', order.buyer_id)
        .maybeSingle();
      buyer = buyerProfile;
    } else if (order.guest_name) {
      buyer = { id: null, first_name: order.guest_name, last_name: null, phone: order.guest_phone, avatar_url: null };
    }

    const [businessResult, itemsResult, paymentsResult, refundsResult] = await Promise.all([
      supabaseAdmin.from('businesses').select('id, name, slug, logo_url, phone, address, latitude, longitude').eq('id', order.business_id).single(),
      supabaseAdmin.from('order_items').select('id, title, price, quantity, total, listing_id, seller_id').eq('order_id', order.id),
      supabaseAdmin.from('payments').select('id, amount, method, status, paid_at, created_at, paymongo_payment_id').eq('order_id', order.id),
      supabaseAdmin.from('refunds').select('id, amount, reason, status, images, requested_by, processed_by, created_at').eq('order_id', order.id).order('created_at', { ascending: false }).limit(1),
    ]);

    const business = businessResult.data;
    const items = itemsResult.data || [];
    const payments = paymentsResult.data || [];

    // Fetch listing info and images for items
    const listingIds = items.map(item => item.listing_id).filter(Boolean);
    const sellerIds = items.map(item => item.seller_id).filter(Boolean);

    const [listingsResult, sellersResult, imagesResult] = await Promise.all([
      listingIds.length > 0
        ? supabaseAdmin.from('listings').select('id, slug').in('id', listingIds)
        : { data: [] },
      sellerIds.length > 0
        ? supabaseAdmin.from('profiles').select('id, first_name, last_name').in('id', sellerIds)
        : { data: [] },
      listingIds.length > 0
        ? supabaseAdmin.from('listing_images').select('listing_id, image_url, is_primary, sort_order').in('listing_id', listingIds)
        : { data: [] },
    ]);

    const listingsMap = {};
    (listingsResult.data || []).forEach(l => { listingsMap[l.id] = l; });
    const sellersMap = {};
    (sellersResult.data || []).forEach(s => { sellersMap[s.id] = s; });
    const imagesByListing = {};
    (imagesResult.data || []).forEach(img => {
      if (!imagesByListing[img.listing_id]) imagesByListing[img.listing_id] = [];
      imagesByListing[img.listing_id].push(img);
    });

    // Check authorization: buyer, business owner, or admin
    const isBuyer = order.buyer_id && order.buyer_id === userId;
    const isBusinessOwner = userRole === 'business';
    const isAdmin = userRole === 'admin';

    // For business owners, verify they own this business
    // (skipped when they are the buyer of this order — layered model)
    if (isBusinessOwner && !isAdmin && !isBuyer) {
      const { data: businessProfile } = await supabaseAdmin
        .from('businesses')
        .select('id')
        .eq('owner_id', userId)
        .single();

      if (!businessProfile || businessProfile.id !== business?.id) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
    }

    if (!isBuyer && !isBusinessOwner && !isAdmin) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Enrich items with listing and seller data
    const enrichedItems = items.map(item => {
      const listing = listingsMap[item.listing_id];
      const images = imagesByListing[item.listing_id] || [];
      const primaryImage = images.find(img => img.is_primary)?.image_url
        || images.sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url
        || null;
      return {
        ...item,
        listing: {
          id: listing?.id,
          slug: listing?.slug,
          primary_image: primaryImage,
        },
        seller: sellersMap[item.seller_id] || null,
      };
    });

    const latestRefund = refundsResult.data?.[0] || null;

    res.json({
      order: { ...order, buyer, business, items: enrichedItems, payments, refund: latestRefund },
    });
  } catch (err) {
    console.error('Get order error:', err);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
};

// ============================================================
// UPDATE ORDER STATUS: Business updates order status
// ============================================================

const updateOrderStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.profile?.role;
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['confirmed', 'processing', 'ready_for_pickup', 'completed'];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    // Fetch order
    const { data: order, error: fetchError } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, business_id, status, buyer_id, payment_method, payment_status')
      .eq('id', id)
      .single();

    if (fetchError || !order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Verify business ownership or admin
    if (userRole === 'business') {
      const { data: businessProfile } = await supabaseAdmin
        .from('businesses')
        .select('id')
        .eq('owner_id', userId)
        .single();

      if (!businessProfile || businessProfile.id !== order.business_id) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
    } else if (userRole !== 'admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // An online order only moves forward once it is paid. Otherwise it would keep its stock with
    // no time limit and could be handed over without payment. Ask PayMongo before refusing.
    if (ONLINE_METHODS.includes(order.payment_method) && ['pending', 'failed'].includes(order.payment_status)) {
      const { data: payment } = await supabaseAdmin
        .from('payments')
        .select('id, paymongo_payment_id, status')
        .eq('order_id', id)
        .maybeSingle();
      const check = await checkPendingPaymentStatus(payment, id);
      if (check.payment_status !== 'paid') {
        return res.status(400).json({ error: 'The buyer has not paid for this online order yet. You can continue once the payment arrives.' });
      }
      if (check.order_status === status) {
        const { data: paidOrder } = await supabaseAdmin.from('orders').select().eq('id', id).single();
        return res.json({ message: `Order status updated to "${status}"`, order: paidOrder });
      }
      order.status = check.order_status || order.status;
    }

    // Validate status transitions
    const validTransitions = {
      pending: ['confirmed'],
      confirmed: ['processing', 'cancelled'],
      processing: ['ready_for_pickup', 'cancelled'],
      ready_for_pickup: ['completed'],
    };

    if (!validTransitions[order.status]?.includes(status)) {
      return res.status(400).json({
        error: `Cannot transition from "${order.status}" to "${status}"`
      });
    }

    // Build update object
    const updates = { status };
    if (status === 'confirmed') updates.confirmed_at = new Date().toISOString();
    if (status === 'completed') updates.completed_at = new Date().toISOString();
    if (status === 'cancelled') updates.cancelled_at = new Date().toISOString();

    const { data: updatedOrder, error: updateError } = await supabaseAdmin
      .from('orders')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      return res.status(400).json({ error: updateError.message });
    }

    // A cancelled order puts its items back on sale
    if (status === 'cancelled') {
      await releaseOrderStock(id);
    }

    // If completed, update payment status for cash on pickup
    if (status === 'completed' && order.payment_method === 'cash_on_pickup') {
      await supabaseAdmin
        .from('orders')
        .update({ payment_status: 'paid' })
        .eq('id', id);
      await supabaseAdmin
        .from('payments')
        .update({ status: 'paid', paid_at: new Date().toISOString() })
        .eq('order_id', id)
        .eq('method', 'cash_on_pickup');
    }

    if (order.buyer_id) {
      const statusLabels = {
        confirmed: 'confirmed',
        processing: 'being processed',
        ready_for_pickup: 'ready for pickup',
        completed: 'completed',
      };
      await createNotification({
        userId: order.buyer_id,
        type: 'order',
        title: 'Order updated',
        body: `Your order ${order.order_number} is now ${statusLabels[status] || status}.`,
        data: { link: `/orders/${order.id}`, image: await getOrderImage(order.id) },
      });
    }

    res.json({
      message: `Order status updated to "${status}"`,
      order: updatedOrder,
    });
  } catch (err) {
    console.error('Update order status error:', err);
    res.status(500).json({ error: 'Failed to update order status' });
  }
};

// ============================================================
// CANCEL ORDER
// ============================================================

// Tell the other side: the shop when the buyer cancels, otherwise the buyer.
const notifyOrderCancelled = async (order, byBuyer) => {
  if (byBuyer) {
    const { data: business } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', order.business_id)
      .single();

    if (business?.owner_id) {
      await createNotification({
        userId: business.owner_id,
        type: 'order',
        title: 'Order cancelled',
        body: `Order ${order.order_number} was cancelled by the buyer.`,
        data: { link: `/orders/${order.id}`, image: await getOrderImage(order.id) },
      });
    }
  } else if (order.buyer_id) {
    await createNotification({
      userId: order.buyer_id,
      type: 'order',
      title: 'Order cancelled',
      body: `Your order ${order.order_number} has been cancelled.`,
      data: { link: `/orders/${order.id}`, image: await getOrderImage(order.id) },
    });
  }
};

const cancelOrder = async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.profile?.role;
    const { id } = req.params;
    const { cancellation_reason } = req.body;

    // Fetch order with items
    const { data: order, error: fetchError } = await supabaseAdmin
      .from('orders')
      .select(`
        id, order_number, buyer_id, business_id, status, payment_method, payment_status,
        items:order_items(id, listing_id, quantity)
      `)
      .eq('id', id)
      .single();

    if (fetchError || !order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Check authorization
    const isBuyer = order.buyer_id === userId;
    let isBusinessOwner = false;

    if (userRole === 'business') {
      const { data: businessProfile } = await supabaseAdmin
        .from('businesses')
        .select('id')
        .eq('owner_id', userId)
        .single();
      isBusinessOwner = businessProfile?.id === order.business_id;
    }

    if (!isBuyer && !isBusinessOwner && userRole !== 'admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Check if order can be cancelled
    if (!['pending', 'confirmed', 'processing'].includes(order.status)) {
      return res.status(400).json({
        error: `Cannot cancel order with status "${order.status}"`
      });
    }

    // An unpaid online order may still have a payment page open. Ask PayMongo first (the
    // buyer may already have paid), then cancel the order and close that page.
    if (order.status === 'pending' && ONLINE_METHODS.includes(order.payment_method)
      && ['pending', 'failed'].includes(order.payment_status)) {
      let outcome;
      try {
        outcome = await cancelUnpaidOnlineOrder(id, cancellation_reason || null);
      } catch (err) {
        console.error('Could not cancel unpaid order:', id, err?.response?.data || err.message);
        return res.status(502).json({ error: 'We could not check the payment for this order, so it was not cancelled. Please try again in a moment.' });
      }

      if (outcome === 'cancelled') {
        await notifyOrderCancelled(order, isBuyer);
        return res.json({ message: 'Order cancelled successfully' });
      }
      if (outcome === 'skipped') {
        return res.status(409).json({ error: 'This order was just updated or its payment is still being processed. Please refresh and try again in a moment.' });
      }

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
        cancellation_reason: cancellation_reason || null,
      })
      .eq('id', id)
      .eq('status', order.status)
      .select('id')
      .maybeSingle();

    if (!claimedOrder) {
      return res.status(409).json({ error: 'This order was already updated. Please refresh.' });
    }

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
          return res.status(502).json({ error: 'Could not refund the payment. The order was not cancelled; please try again.' });
        }
      }
    }

    // Record the refund on the order (status was already set by the claim above)
    if (needsRefund) {
      const { error: updateError } = await supabaseAdmin
        .from('orders')
        .update({ payment_status: 'refunded', refund_status: 'refunded', refunded_at: new Date().toISOString() })
        .eq('id', id);

      if (updateError) {
        console.error('Cancel order refund-record error:', updateError);
        return res.status(500).json({ error: 'Order cancelled and refunded, but recording the refund failed. Contact support.' });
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

    await notifyOrderCancelled(order, isBuyer);

    res.json({ message: 'Order cancelled successfully' });
  } catch (err) {
    console.error('Cancel order error:', err);
    res.status(500).json({ error: 'Failed to cancel order' });
  }
};

// ============================================================
// RESCHEDULE PICKUP: Buyer changes preferred pickup date/time
// ============================================================

const reschedulePickup = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { preferredPickupDate, preferredPickupTime } = req.body;

    if (!preferredPickupDate || !/^\d{4}-\d{2}-\d{2}$/.test(preferredPickupDate)) {
      return res.status(400).json({ error: 'A valid pickup date is required' });
    }

    const validPickupTimes = ['morning', 'afternoon', 'evening'];
    if (!validPickupTimes.includes(preferredPickupTime)) {
      return res.status(400).json({ error: 'Invalid pickup time. Must be "morning", "afternoon" or "evening"' });
    }

    // Same window as checkout: tomorrow through 30 days out
    const pickup = new Date(preferredPickupDate + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const minDate = new Date(today);
    minDate.setDate(minDate.getDate() + 1);
    const maxDate = new Date(today);
    maxDate.setDate(maxDate.getDate() + 30);
    if (isNaN(pickup) || pickup < minDate || pickup > maxDate) {
      return res.status(400).json({ error: 'Pickup date must be between tomorrow and 30 days from now' });
    }

    const { data: order } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, buyer_id, business_id, status')
      .eq('id', id)
      .single();

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    if (order.buyer_id !== userId) {
      return res.status(403).json({ error: 'Only the buyer can reschedule pickup' });
    }
    if (!['pending', 'confirmed', 'processing'].includes(order.status)) {
      return res.status(400).json({ error: `Cannot reschedule pickup for an order with status "${order.status}"` });
    }

    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({ preferred_pickup_date: preferredPickupDate, preferred_pickup_time: preferredPickupTime })
      .eq('id', id)
      .eq('status', order.status);

    if (updateError) {
      return res.status(400).json({ error: updateError.message });
    }

    const { data: business } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', order.business_id)
      .single();

    if (business?.owner_id) {
      await createNotification({
        userId: business.owner_id,
        type: 'order',
        title: 'Pickup rescheduled',
        body: `Order ${order.order_number} pickup was moved to ${preferredPickupDate} (${preferredPickupTime}).`,
        data: { link: `/orders/${order.id}`, image: await getOrderImage(order.id) },
      });
    }

    res.json({ message: 'Pickup rescheduled successfully' });
  } catch (err) {
    console.error('Reschedule pickup error:', err);
    res.status(500).json({ error: 'Failed to reschedule pickup' });
  }
};

// ============================================================
// GET BUSINESS ORDERS: Business views incoming orders
// ============================================================

const getBusinessOrders = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 10, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Get business ID for this user
    const { data: business } = await supabaseAdmin
      .from('businesses')
      .select('id')
      .eq('owner_id', userId)
      .single();

    if (!business) {
      return res.status(404).json({ error: 'Business not found' });
    }

    let query = supabaseAdmin
      .from('orders')
      .select(`
        id, order_number, status, subtotal, total,
        buyer_id, guest_name, guest_phone,
        payment_method, payment_status, pickup_address, notes,
        preferred_pickup_date, preferred_pickup_time,
        confirmed_at, completed_at, cancelled_at, created_at,
        refund_status, refund_reason,
        items:order_items(id, listing_id, title, price, quantity, total)
      `, { count: 'exact' })
      .eq('business_id', business.id)
      .order('created_at', { ascending: false });

    if (status === 'refunded') {
      query = query.eq('refund_status', 'refunded');
    } else if (status === 'cancelled') {
      query = query.eq('status', 'cancelled').eq('refund_status', 'none');
    } else if (status) {
      query = query.eq('status', status);
    }

    query = query.range(offset, offset + parseInt(limit) - 1);

    const { data: orders, count, error } = await query;

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    // Fetch buyer info for each order separately
    const buyerIds = [...new Set((orders || []).map(o => o.buyer_id).filter(Boolean))];
    let buyersMap = {};
    if (buyerIds.length > 0) {
      const { data: buyers } = await supabaseAdmin
        .from('profiles')
        .select('id, first_name, last_name, phone')
        .in('id', buyerIds);
      if (buyers) {
        buyers.forEach(b => { buyersMap[b.id] = b; });
      }
    }

    const ordersWithBuyers = (orders || []).map(o => {
      let buyer = buyersMap[o.buyer_id] || null;
      if (!buyer && o.guest_name) {
        buyer = { id: null, first_name: o.guest_name, last_name: null, phone: o.guest_phone };
      }
      return { ...o, buyer };
    });

    // Fetch listing images for all items
    const listingIds = [...new Set(
      ordersWithBuyers.flatMap(o => o.items?.map(i => i.listing_id).filter(Boolean) || [])
    )];

    let imagesMap = {};
    if (listingIds.length > 0) {
      const { data: images } = await supabaseAdmin
        .from('listing_images')
        .select('listing_id, image_url, is_primary, sort_order')
        .in('listing_id', listingIds);

      if (images) {
        images.forEach(img => {
          if (!imagesMap[img.listing_id]) imagesMap[img.listing_id] = [];
          imagesMap[img.listing_id].push(img);
        });
      }
    }

    // Attach primary image to each item
    const finalOrders = ordersWithBuyers.map(order => ({
      ...order,
      items: (order.items || []).map(item => {
        const imgs = imagesMap[item.listing_id] || [];
        const primaryImage = imgs.find(i => i.is_primary)?.image_url
          || imgs.sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url
          || null;
        return { ...item, listing_image: primaryImage };
      }),
    }));

    const total = count || 0;
    const pages = Math.ceil(total / parseInt(limit));

    res.json({
      orders: finalOrders,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages },
    });
  } catch (err) {
    console.error('Get business orders error:', err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
};

module.exports = {
  checkout,
  createWalkInOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
  reschedulePickup,
  getBusinessOrders,
};

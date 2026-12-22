-- ============================================================
-- Migration 034: Atomic order stock and payment hold expiry
-- 1. orders.stock_hold_expires_at: how long an unpaid online order may keep its stock.
--    Refreshed on every payment attempt, so a retry on an older order is not swept mid-payment.
-- 2. Order stock moves in single transactions. Each function locks the order row first and
--    then the listings (in id order, so two orders cannot deadlock). Any error rolls back the
--    stock AND the stock_reserved flag together, so they can never disagree.
--    FOR NO KEY UPDATE, not FOR UPDATE: saving another buyer's order_items takes a key-share
--    lock on the same listings, and the stronger lock would deadlock with it.
-- Run this BEFORE deploying the server code that calls these functions.
-- ============================================================

INSERT INTO schema_version (version, description)
VALUES (34, 'Atomic order stock functions and payment hold expiry')
ON CONFLICT (version) DO NOTHING;

-- The default also covers orders inserted without it (e.g. by the previous server version).
-- It is ignored for cash and paid orders.
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS stock_hold_expires_at TIMESTAMP WITH TIME ZONE
    DEFAULT (NOW() + INTERVAL '30 minutes');

DROP INDEX IF EXISTS idx_orders_unpaid_reserved;
CREATE INDEX IF NOT EXISTS idx_orders_stock_hold
    ON orders(stock_hold_expires_at)
    WHERE stock_reserved = TRUE;

-- Give back the stock an order holds. Returns FALSE when it was not holding any.
CREATE OR REPLACE FUNCTION release_order_stock(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_held BOOLEAN;
    r RECORD;
BEGIN
    SELECT stock_reserved INTO v_held FROM orders WHERE id = p_order_id FOR NO KEY UPDATE;
    IF NOT FOUND OR NOT v_held THEN
        RETURN FALSE;
    END IF;

    FOR r IN
        SELECT listing_id, SUM(quantity)::INTEGER AS qty
        FROM order_items
        WHERE order_id = p_order_id AND listing_id IS NOT NULL
        GROUP BY listing_id ORDER BY listing_id
    LOOP
        UPDATE listings
        SET quantity_available = quantity_available + r.qty,
            sold_count = GREATEST(0, COALESCE(sold_count, 0) - r.qty)
        WHERE id = r.listing_id;
    END LOOP;

    UPDATE orders SET stock_reserved = FALSE WHERE id = p_order_id;
    RETURN TRUE;
END;
$$;

-- Take stock for an order that is not holding any. Returns TRUE when the order holds its
-- stock afterwards, FALSE (and changes nothing) when an item is inactive or short.
-- p_force is for money already received: never refuse, clamp at 0.
CREATE OR REPLACE FUNCTION reserve_order_stock(p_order_id UUID, p_force BOOLEAN DEFAULT FALSE)
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_held BOOLEAN;
    v_status listing_status;
    v_available INTEGER;
    r RECORD;
BEGIN
    -- A second caller waits here until the first has finished, then sees the real outcome.
    SELECT stock_reserved INTO v_held FROM orders WHERE id = p_order_id FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order % not found', p_order_id;
    END IF;
    IF v_held THEN
        RETURN TRUE;
    END IF;

    -- Check and lock every item before changing any of them
    FOR r IN
        SELECT listing_id, SUM(quantity)::INTEGER AS qty
        FROM order_items
        WHERE order_id = p_order_id AND listing_id IS NOT NULL
        GROUP BY listing_id ORDER BY listing_id
    LOOP
        SELECT status, quantity_available INTO v_status, v_available
        FROM listings WHERE id = r.listing_id FOR NO KEY UPDATE;
        IF NOT p_force AND (NOT FOUND OR v_status <> 'active' OR v_available < r.qty) THEN
            RETURN FALSE;
        END IF;
    END LOOP;

    UPDATE listings l
    SET quantity_available = GREATEST(0, l.quantity_available - i.qty),
        sold_count = COALESCE(l.sold_count, 0) + i.qty
    FROM (
        SELECT listing_id, SUM(quantity)::INTEGER AS qty
        FROM order_items
        WHERE order_id = p_order_id AND listing_id IS NOT NULL
        GROUP BY listing_id
    ) i
    WHERE l.id = i.listing_id;

    UPDATE orders SET stock_reserved = TRUE WHERE id = p_order_id;
    RETURN TRUE;
END;
$$;

-- Checkout: take stock for new items ([{"listing_id": "...", "quantity": 1}]), first moving
-- over whatever the buyer's own earlier unpaid orders (p_replaces) still hold.
-- Returns NULL on success, or the id of the first listing that is unavailable. In that case
-- nothing changes and the earlier orders keep their stock.
CREATE OR REPLACE FUNCTION reserve_checkout_stock(p_items JSONB, p_replaces UUID[] DEFAULT '{}')
RETURNS UUID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_short UUID;
    r RECORD;
BEGIN
    BEGIN
        -- Lock every listing involved up front, in one order
        PERFORM 1 FROM orders WHERE id = ANY(p_replaces) ORDER BY id FOR NO KEY UPDATE;
        PERFORM 1 FROM listings
        WHERE id IN (
            SELECT (i->>'listing_id')::UUID FROM jsonb_array_elements(p_items) i
            UNION
            SELECT listing_id FROM order_items WHERE order_id = ANY(p_replaces)
        )
        ORDER BY id FOR NO KEY UPDATE;

        FOR r IN SELECT id FROM orders WHERE id = ANY(p_replaces) ORDER BY id LOOP
            PERFORM release_order_stock(r.id);
        END LOOP;

        FOR r IN
            SELECT (i->>'listing_id')::UUID AS listing_id, SUM((i->>'quantity')::INTEGER)::INTEGER AS qty
            FROM jsonb_array_elements(p_items) i
            GROUP BY 1 ORDER BY 1
        LOOP
            UPDATE listings
            SET quantity_available = quantity_available - r.qty,
                sold_count = COALESCE(sold_count, 0) + r.qty
            WHERE id = r.listing_id AND status = 'active' AND quantity_available >= r.qty;
            IF NOT FOUND THEN
                v_short := r.listing_id;
                RAISE EXCEPTION USING ERRCODE = 'GP001', MESSAGE = 'listing unavailable';
            END IF;
        END LOOP;
    EXCEPTION WHEN SQLSTATE 'GP001' THEN
        -- Undoes everything in the block above, including the released orders
        RETURN v_short;
    END;
    RETURN NULL;
END;
$$;

-- Undo reserve_checkout_stock for items that did not end up in an order
CREATE OR REPLACE FUNCTION release_checkout_stock(p_items JSONB)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT (i->>'listing_id')::UUID AS listing_id, SUM((i->>'quantity')::INTEGER)::INTEGER AS qty
        FROM jsonb_array_elements(p_items) i
        GROUP BY 1 ORDER BY 1
    LOOP
        UPDATE listings
        SET quantity_available = quantity_available + r.qty,
            sold_count = GREATEST(0, COALESCE(sold_count, 0) - r.qty)
        WHERE id = r.listing_id;
    END LOOP;
END;
$$;

-- Server-only: functions in `public` are callable through the API by default
REVOKE EXECUTE ON FUNCTION release_order_stock(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION reserve_order_stock(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION reserve_checkout_stock(JSONB, UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION release_checkout_stock(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION release_order_stock(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION reserve_order_stock(UUID, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION reserve_checkout_stock(JSONB, UUID[]) TO service_role;
GRANT EXECUTE ON FUNCTION release_checkout_stock(JSONB) TO service_role;

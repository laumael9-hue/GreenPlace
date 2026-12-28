import { useState, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Trash2, Minus, Plus, Package, Loader2 } from 'lucide-react';
import { useCart } from '../context/CartContext';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import PageHeader from '../components/layout/PageHeader';

const peso = (amount) => `₱${parseFloat(amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export default function Cart() {
  const navigate = useNavigate();
  const { items, loading, itemCount, updateQuantity, removeItem, clearAll } = useCart();
  const [updatingId, setUpdatingId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  // Everything available is selected by default; this tracks what the shopper unticked.
  const [excludedIds, setExcludedIds] = useState(() => new Set());

  // Group items by store
  const storeGroups = useMemo(() => {
    const groups = {};
    items.forEach(item => {
      const listing = item.listing || {};
      const business = listing.business;
      const seller = listing.seller;

      const storeId = business?.id || seller?.id || 'unknown';
      const storeName = business?.name || (seller ? `${seller.first_name} ${seller.last_name}` : 'Unknown Seller');
      const storeSlug = business?.slug || null;
      const storeLogo = business?.logo_url || seller?.avatar_url || null;

      if (!groups[storeId]) {
        groups[storeId] = {
          storeId,
          storeName,
          storeSlug,
          storeLogo,
          isBusiness: !!business,
          items: [],
          subtotal: 0,
        };
      }
      groups[storeId].items.push(item);
      if (listing.status === 'active') {
        groups[storeId].subtotal += parseFloat(listing.price || 0) * item.quantity;
      }
    });

    return Object.values(groups).map(g => ({
      ...g,
      subtotal: Math.round(g.subtotal * 100) / 100,
    }));
  }, [items]);

  // All active (available) item IDs
  const activeItemIds = useMemo(() => {
    return items
      .filter(item => item.listing?.status === 'active')
      .map(item => item.id);
  }, [items]);

  const selectedIds = useMemo(
    () => new Set(activeItemIds.filter(id => !excludedIds.has(id))),
    [activeItemIds, excludedIds]
  );

  // Selection helpers
  const allSelected = activeItemIds.length > 0 && activeItemIds.every(id => selectedIds.has(id));
  const someSelected = activeItemIds.some(id => selectedIds.has(id));

  const toggleSelectAll = useCallback(() => {
    setExcludedIds(allSelected ? new Set(activeItemIds) : new Set());
  }, [allSelected, activeItemIds]);

  const toggleStore = useCallback((storeItemIds) => {
    setExcludedIds(prev => {
      const next = new Set(prev);
      const allStoreSelected = storeItemIds.every(id => !next.has(id));
      storeItemIds.forEach(id => {
        if (allStoreSelected) {
          next.add(id);
        } else {
          next.delete(id);
        }
      });
      return next;
    });
  }, []);

  const toggleItem = useCallback((itemId) => {
    setExcludedIds(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  }, []);

  // Compute selected subtotals
  const selectedSummary = useMemo(() => {
    const groups = storeGroups.map(group => {
      const selectedItems = group.items.filter(item =>
        selectedIds.has(item.id) && item.listing?.status === 'active'
      );
      const groupSubtotal = selectedItems.reduce((sum, item) =>
        sum + parseFloat(item.listing.price || 0) * item.quantity, 0
      );
      return {
        ...group,
        selectedCount: selectedItems.length,
        selectedSubtotal: Math.round(groupSubtotal * 100) / 100,
      };
    });

    const totalSelectedItems = groups.reduce((sum, g) => sum + g.selectedCount, 0);
    const totalSubtotal = groups.reduce((sum, g) => sum + g.selectedSubtotal, 0);

    return {
      groups,
      totalSelectedItems,
      totalSubtotal: Math.round(totalSubtotal * 100) / 100,
    };
  }, [storeGroups, selectedIds]);

  const handleUpdateQuantity = async (cartItemId, newQty) => {
    if (newQty < 1) return;
    setUpdatingId(cartItemId);
    await updateQuantity(cartItemId, newQty);
    setUpdatingId(null);
  };

  const handleRemove = async (cartItemId) => {
    setRemovingId(cartItemId);
    setExcludedIds(prev => {
      const next = new Set(prev);
      next.delete(cartItemId);
      return next;
    });
    await removeItem(cartItemId);
    setRemovingId(null);
  };

  const handleClearAll = async () => {
    setClearing(true);
    setExcludedIds(new Set());
    await clearAll();
    setClearing(false);
    setShowClearConfirm(false);
  };

  const handleCheckout = () => {
    const selected = Array.from(selectedIds);
    sessionStorage.setItem('checkoutItems', JSON.stringify(selected));
    navigate('/checkout');
  };

  if (loading && items.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <PageHeader
        title="Your cart"
        note={itemCount > 0 && `${itemCount} ${itemCount === 1 ? 'item' : 'items'} from ${storeGroups.length} ${storeGroups.length === 1 ? 'shop' : 'shops'}`}
      >
        <Link to="/marketplace" className="self-start sm:self-auto min-h-[44px] inline-flex items-center font-semibold underline underline-offset-4 decoration-2 hover:decoration-4">Keep shopping</Link>
      </PageHeader>

      <div className="max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-32 lg:pb-24">
        {items.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="w-8 h-8" />}
            title="Your cart is empty"
            description="Find something you like and it will show up here."
            action={
              <Link to="/marketplace">
                <Button>Shop all products</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid lg:grid-cols-[1fr_24rem] gap-x-16 gap-y-10">
            <div>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-gray-300">
                <label className="flex items-center gap-3 min-h-[44px] cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                    onChange={toggleSelectAll}
                  />
                  {allSelected || !someSelected ? 'Select all' : `${selectedSummary.totalSelectedItems} of ${activeItemIds.length} selected`}
                </label>
                <button onClick={() => setShowClearConfirm(true)} className="min-h-[44px] font-medium underline underline-offset-4 hover:text-primary-700">Empty cart</button>
              </div>

              {selectedSummary.groups.map(group => (
                <StoreGroup
                  key={group.storeId}
                  group={group}
                  selectedIds={selectedIds}
                  updatingId={updatingId}
                  removingId={removingId}
                  onUpdateQuantity={handleUpdateQuantity}
                  onRemove={handleRemove}
                  onToggleStore={toggleStore}
                  onToggleItem={toggleItem}
                />
              ))}
            </div>

            <div>
              <Card className="lg:sticky lg:top-28 !rounded-3xl">
                <h2 className="text-2xl font-semibold mb-5">Summary</h2>
                <dl className="space-y-3">
                  {selectedSummary.groups.filter(g => g.selectedCount > 0).length > 1 && selectedSummary.groups.filter(g => g.selectedCount > 0).map(group => (
                    <div key={group.storeId} className="flex justify-between gap-4">
                      <dt className="truncate text-gray-600">{group.storeName}</dt>
                      <dd className="tabular-nums">{peso(group.selectedSubtotal)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-600">Pickup at the shop</dt>
                    <dd>Free</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 pt-4 border-t border-gray-200">
                    <dt className="font-semibold">Total</dt>
                    <dd className="font-display text-3xl font-semibold tabular-nums">{peso(selectedSummary.totalSubtotal)}</dd>
                  </div>
                </dl>
                <Button size="lg" className="hidden lg:flex w-full mt-6" disabled={selectedSummary.totalSelectedItems === 0} onClick={handleCheckout}>
                  Check out
                </Button>
                {selectedSummary.totalSelectedItems === 0 && <p className="mt-3 text-gray-600">Tick the items you want to buy.</p>}
                <p className="mt-4 text-[15px] text-gray-600">
                  Items are not reserved until you place the order.{storeGroups.length > 1 && ' Each shop prepares its own order.'}
                </p>
              </Card>
            </div>

            <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white border-t border-gray-200">
              <p className="flex-1">
                <span className="block text-sm text-gray-600">Total</span>
                <span className="font-display text-xl font-semibold tabular-nums">{peso(selectedSummary.totalSubtotal)}</span>
              </p>
              <Button size="lg" disabled={selectedSummary.totalSelectedItems === 0} onClick={handleCheckout}>Check out</Button>
            </div>
          </div>
        )}
      </div>

      {/* Clear Cart Confirmation Modal */}
      <Modal open={showClearConfirm} onClose={() => setShowClearConfirm(false)} title="Empty your cart?">
        <p className="text-gray-600 mb-6">
          This removes every item from your cart.
        </p>
        <div className="flex gap-3 justify-end">
          <Button variant="secondary" onClick={() => setShowClearConfirm(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleClearAll} disabled={clearing}>
            {clearing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Empty cart
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function StoreGroup({ group, selectedIds, updatingId, removingId, onUpdateQuantity, onRemove, onToggleStore, onToggleItem }) {
  const { storeName, storeSlug, isBusiness, items, selectedCount, selectedSubtotal } = group;
  const activeItems = items.filter(i => i.listing?.status === 'active');
  const activeItemIds = activeItems.map(i => i.id);
  const allStoreSelected = activeItemIds.length > 0 && activeItemIds.every(id => selectedIds.has(id));
  const someStoreSelected = activeItemIds.some(id => selectedIds.has(id));

  return (
    <section className="py-6 border-b border-gray-300 last:border-0">
      <div className="flex items-center gap-3">
        {activeItems.length > 1 && (
          <input
            type="checkbox"
            aria-label={`Select everything from ${storeName}`}
            checked={allStoreSelected}
            ref={(el) => { if (el) el.indeterminate = someStoreSelected && !allStoreSelected; }}
            onChange={() => onToggleStore(activeItemIds)}
          />
        )}
        <h2 className="text-xl font-semibold">
          {isBusiness && storeSlug ? <Link to={`/establishments/${storeSlug}`} className="hover:underline underline-offset-4 decoration-2">{storeName}</Link> : storeName}
        </h2>
      </div>
      <ul>
        {items.map(item => (
          <CartItem
            key={item.id}
            item={item}
            isSelected={selectedIds.has(item.id)}
            updatingId={updatingId}
            removingId={removingId}
            onUpdateQuantity={onUpdateQuantity}
            onRemove={onRemove}
            onToggleItem={onToggleItem}
          />
        ))}
      </ul>
      {selectedCount > 1 && (
        <p className="mt-4 text-right text-gray-600">From this shop <span className="ml-2 font-semibold text-gray-950 tabular-nums">{peso(selectedSubtotal)}</span></p>
      )}
    </section>
  );
}

const STEP = 'w-11 h-11 flex items-center justify-center rounded-full hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors';

function CartItem({ item, isSelected, updatingId, removingId, onUpdateQuantity, onRemove, onToggleItem }) {
  const listing = item.listing || {};
  const isUpdating = updatingId === item.id;
  const isRemoving = removingId === item.id;
  const isUnavailable = listing.status !== 'active';

  return (
    <li className={`flex gap-3 sm:gap-4 pt-5 transition-opacity duration-300 ${isRemoving ? 'opacity-40' : ''}`}>
      <input
        type="checkbox"
        aria-label={`Select ${listing.title}`}
        checked={isSelected && !isUnavailable}
        disabled={isUnavailable}
        onChange={() => onToggleItem(item.id)}
        className="mt-1"
      />
      <Link to={`/marketplace/${listing.slug}`} tabIndex={-1} aria-hidden="true" className={`shrink-0 w-24 sm:w-28 aspect-[4/5] rounded-2xl overflow-hidden bg-primary-50 transition-opacity duration-300 ${isSelected ? '' : 'opacity-50'}`}>
        {listing.primary_image ? (
          <img src={listing.primary_image} alt="" className="w-full h-full object-cover" />
        ) : (
          <span className="w-full h-full flex items-center justify-center"><Package className="w-7 h-7 text-primary-300" /></span>
        )}
      </Link>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <Link to={`/marketplace/${listing.slug}`} className="font-display text-lg font-semibold leading-snug hover:underline underline-offset-4 decoration-2">{listing.title}</Link>
          <p className="shrink-0 text-lg font-semibold tabular-nums">{peso(listing.price * item.quantity)}</p>
        </div>
        {isUnavailable
          ? <p className="mt-1 font-medium text-red-700">No longer available</p>
          : item.quantity > 1 && <p className="mt-0.5 text-gray-600 tabular-nums">{peso(listing.price)} each</p>}

        <div className="mt-auto pt-3 flex items-center justify-between gap-3">
          <div role="group" aria-label={`Quantity of ${listing.title}`} className="flex items-center rounded-full border border-gray-300 bg-white">
            <button onClick={() => onUpdateQuantity(item.id, item.quantity - 1)} disabled={isUpdating || item.quantity <= 1 || isUnavailable} aria-label="One fewer" className={STEP}>
              <Minus className="w-4 h-4" />
            </button>
            <span aria-live="polite" className={`w-7 text-center font-semibold tabular-nums transition-opacity ${isUpdating ? 'opacity-40' : ''}`}>{item.quantity}</span>
            <button onClick={() => onUpdateQuantity(item.id, item.quantity + 1)} disabled={isUpdating || item.quantity >= listing.quantity_available || isUnavailable} aria-label="One more" className={STEP}>
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <button onClick={() => onRemove(item.id)} disabled={isRemoving} aria-label={`Remove ${listing.title}`} className="w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-gray-600 hover:text-red-700 hover:bg-red-50 transition-colors">
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </div>
    </li>
  );
}

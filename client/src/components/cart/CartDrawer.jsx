import { useEffect, useRef } from 'react';
import { X, ShoppingBag, Trash2, Check } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';

const peso = (amount) => `₱${parseFloat(amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

// A sheet from the bottom on phones, a panel from the right on larger screens.
export default function CartDrawer() {
  const { isCartOpen, closeCart, items, subtotal, itemCount, removeItem, lastAddedId } = useCart();
  const navigate = useNavigate();
  const panelRef = useRef(null);
  const added = items.find((i) => i.id === lastAddedId);
  const ordered = added ? [added, ...items.filter((i) => i !== added)] : items;

  // Keyboard: focus moves into the cart, Escape closes it, focus goes back where it was.
  useEffect(() => {
    if (!isCartOpen) return;
    const opener = document.activeElement;
    panelRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') closeCart(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.({ preventScroll: true });
    };
    // closeCart is recreated on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCartOpen]);

  const handleCheckout = () => {
    sessionStorage.setItem('checkoutItems', JSON.stringify(items.map((i) => i.id)));
    closeCart();
    navigate('/checkout');
  };

  return (
    <div inert={!isCartOpen} className={`fixed inset-0 z-50 ${isCartOpen ? 'visible' : 'invisible transition-[visibility] duration-300'}`}>
      <div
        className={`fixed inset-0 bg-primary-950/50 transition-opacity duration-300 ${isCartOpen ? 'opacity-100' : 'opacity-0'}`}
        onClick={closeCart}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-label="Your cart"
        className={`fixed inset-x-0 bottom-0 h-[78vh] rounded-t-3xl sm:left-auto sm:h-full sm:w-[27rem] sm:rounded-none bg-white flex flex-col outline-none transition-transform ease-out-expo ${
          isCartOpen ? 'translate-x-0 translate-y-0 duration-500' : 'translate-y-full sm:translate-y-0 sm:translate-x-full duration-300'
        }`}
      >
        <div className="flex items-center justify-between pl-5 sm:pl-6 pr-3 pt-4 pb-3">
          <h2 className="text-2xl font-semibold flex items-center gap-2.5" aria-live="polite">
            {added && (
              <span className="w-7 h-7 rounded-full bg-primary-500 text-primary-950 flex items-center justify-center animate-pop-in">
                <Check className="w-4 h-4" strokeWidth={3} />
              </span>
            )}
            {added ? 'Added to your cart' : 'Your cart'}
          </h2>
          <button
            onClick={closeCart}
            aria-label="Close cart"
            className="w-11 h-11 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 pb-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <ShoppingBag className="w-10 h-10 text-primary-600 mb-4" />
              <p className="text-lg font-semibold">Your cart is empty</p>
              <Link to="/marketplace" onClick={closeCart} className="mt-2 py-2 font-medium underline underline-offset-4 decoration-2 decoration-primary-500">
                Browse the marketplace
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-gray-200">
              {ordered.map((item) => {
                const listing = item.listing || {};
                const to = `/marketplace/${listing.slug}`;
                return (
                  <li key={item.id} className="flex gap-4 py-4">
                    <Link to={to} onClick={closeCart} tabIndex={-1} aria-hidden="true" className="w-20 h-24 rounded-xl bg-primary-50 overflow-hidden shrink-0">
                      {listing.primary_image && <img src={listing.primary_image} alt="" className="w-full h-full object-cover" />}
                    </Link>
                    <div className="flex-1 min-w-0">
                      <Link to={to} onClick={closeCart} className="font-semibold leading-snug line-clamp-2 hover:underline underline-offset-4">
                        {listing.title}
                      </Link>
                      <p className="mt-0.5 text-sm text-gray-600 line-clamp-2">
                        Pick up at {[listing.business?.name || 'the shop', listing.business?.address].filter(Boolean).join(', ')}
                      </p>
                      <p className="mt-1.5 tabular-nums">
                        <span className="font-semibold">{peso(listing.price)}</span>
                        {item.quantity > 1 && <span className="text-gray-600"> × {item.quantity}</span>}
                      </p>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${listing.title}`}
                      className="w-11 h-11 -mr-2 shrink-0 flex items-center justify-center rounded-full text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-[18px] h-[18px]" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-gray-200">
            <div className="flex items-baseline justify-between">
              <span>{itemCount} item{itemCount === 1 ? '' : 's'}, free pickup</span>
              <span className="font-display text-2xl font-semibold tabular-nums">{peso(subtotal)}</span>
            </div>
            <button
              onClick={handleCheckout}
              className="mt-4 w-full h-[52px] rounded-full bg-primary-500 text-primary-950 font-semibold hover:bg-primary-400 active:scale-[0.98] transition-[background-color,transform]"
            >
              Check out
            </button>
            <div className="mt-1 flex justify-center gap-8 font-medium">
              <button onClick={closeCart} className="min-h-[44px] underline underline-offset-4 hover:text-primary-700">Keep shopping</button>
              <Link to="/cart" onClick={closeCart} className="min-h-[44px] inline-flex items-center underline underline-offset-4 hover:text-primary-700">View cart</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

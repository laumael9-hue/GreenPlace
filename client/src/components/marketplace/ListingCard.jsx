import { Link, useNavigate } from 'react-router-dom';
import { Plus, Loader2, Package, Star } from 'lucide-react';
import { loadProductPage, openWithPhoto } from '../../lib/photoTransition';

const CONDITION_LABELS = {
  new: 'New',
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
  used: 'Used',
};

const peso = (amount) => `₱${parseFloat(amount).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

// `photo` sets the photo's shape; `onGreen` tints the small text for the bright green shelf.
export default function ListingCard({ listing, onAddToCart, addingToCart, className = '', photo = 'aspect-[4/5]', onGreen = false }) {
  const navigate = useNavigate();
  const isAdding = addingToCart === listing.id;
  const soldOut = listing.quantity_available < 1;
  const seller = listing.seller;
  const sellerName = listing.business?.name || (seller ? `${seller.first_name} ${seller.last_name}` : 'Seller');
  const city = listing.city || listing.business?.city;
  const to = `/marketplace/${listing.slug}`;
  const wasPrice = parseFloat(listing.original_price) > listing.price ? listing.original_price : null;
  const quiet = onGreen ? 'text-primary-900' : 'text-gray-600';

  const link = {
    to,
    onPointerEnter: () => { loadProductPage().catch(() => {}); },
    onClick: (e) => openWithPhoto(e, navigate, to, listing.primary_image),
  };

  return (
    <article data-card className={`group flex flex-col ${className}`}>
      <Link {...link} tabIndex={-1} aria-hidden="true" className="relative block">
        <div data-card-photo className={`${photo} min-h-0 overflow-clip rounded-2xl ${onGreen ? 'bg-primary-400' : 'bg-primary-50'}`}>
          {listing.primary_image ? (
            <img
              src={listing.primary_image}
              alt=""
              loading="lazy"
              className={`w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-700 ease-out-expo ${soldOut ? 'opacity-50' : ''}`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package className="w-12 h-12 text-primary-300" />
            </div>
          )}
        </div>
        {(soldOut || listing.is_featured) && (
          <span className="absolute top-2.5 left-2.5 px-3 py-1 rounded-full bg-white text-gray-900 text-sm font-semibold">
            {soldOut ? 'Sold out' : 'Featured'}
          </span>
        )}
      </Link>

      <div className="pt-3 flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="text-base sm:text-lg font-semibold leading-snug line-clamp-2">
            <Link {...link} className="hover:underline underline-offset-4 decoration-2">{listing.title}</Link>
          </h3>
          <p className="mt-0.5 font-display text-lg sm:text-xl font-semibold tabular-nums">
            {peso(listing.price)}
            {listing.unit && listing.unit !== 'piece' && (
              <span className={`ml-1 font-sans text-sm font-normal ${quiet}`}>per {listing.unit}</span>
            )}
            {wasPrice && <s className={`ml-2 font-sans text-sm font-normal ${quiet}`}>{peso(wasPrice)}</s>}
          </p>
        </div>
        {onAddToCart && !soldOut && (
          <button
            onClick={() => onAddToCart(listing.id)}
            disabled={isAdding}
            aria-label={`Add ${listing.title} to cart`}
            title="Add to cart"
            className="w-11 h-11 shrink-0 rounded-full bg-primary-500 text-primary-950 flex items-center justify-center hover:bg-primary-400 active:scale-90 transition-[background-color,transform] duration-200"
          >
            {isAdding ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" strokeWidth={2.5} />}
          </button>
        )}
      </div>
      <p className={`mt-1 text-sm leading-snug ${quiet}`}>
        {city ? `Pick up in ${city}` : 'Pick up at the shop'}
      </p>
      <p className={`text-sm truncate ${quiet}`}>
        {sellerName}{listing.condition && `, ${CONDITION_LABELS[listing.condition] || listing.condition}`}
      </p>
      {(listing.rating_count || 0) > 0 && (
        <p className={`flex items-center gap-1 mt-0.5 text-sm ${quiet}`}>
          <Star className={`w-3.5 h-3.5 ${onGreen ? 'fill-primary-950 text-primary-950' : 'text-yellow-400 fill-yellow-400'}`} />
          {parseFloat(listing.rating_avg || 0).toFixed(1)} ({listing.rating_count})
        </p>
      )}
    </article>
  );
}

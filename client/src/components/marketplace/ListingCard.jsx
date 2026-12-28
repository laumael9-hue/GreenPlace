import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Loader2, Package, Flag, Star } from 'lucide-react';
import { loadProductPage, openWithPhoto } from '../../lib/photoTransition';

const CONDITION_LABELS = {
  new: 'New',
  like_new: 'Like New',
  good: 'Good',
  fair: 'Fair',
  used: 'Used',
};

export default function ListingCard({ listing, onAddToCart, addingToCart, onReport, currentUser }) {
  const navigate = useNavigate();
  const isAdding = addingToCart === listing.id;
  const soldOut = listing.quantity_available < 1;
  const seller = listing.seller;
  const business = listing.business;
  const sellerName = business?.name || (seller ? `${seller.first_name} ${seller.last_name}` : 'Seller');
  const to = `/marketplace/${listing.slug}`;
  const details = [CONDITION_LABELS[listing.condition] || listing.condition, listing.city].filter(Boolean).join(', ');
  const discount = listing.original_price && parseFloat(listing.original_price) > listing.price
    ? Math.round((1 - listing.price / listing.original_price) * 100)
    : 0;

  const link = {
    to,
    onPointerEnter: () => { loadProductPage().catch(() => {}); },
    onClick: (e) => openWithPhoto(e, navigate, to, listing.primary_image),
  };

  return (
    <article data-card className="group flex flex-col">
      <div className="relative">
        <Link {...link} tabIndex={-1} aria-hidden="true" className="block">
          <div data-card-photo className="aspect-[4/5] overflow-hidden rounded-2xl bg-primary-50">
            {listing.primary_image ? (
              <img
                src={listing.primary_image}
                alt=""
                loading="lazy"
                className={`w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-1000 ease-out-expo ${soldOut ? 'opacity-60' : ''}`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Package className="w-12 h-12 text-primary-300" />
              </div>
            )}
          </div>
        </Link>

        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 pointer-events-none">
          {discount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-primary-950 text-white text-xs font-semibold">{discount}% off</span>
          )}
          {listing.is_featured && (
            <span className="px-2.5 py-1 rounded-full bg-white text-gray-900 text-xs font-semibold">Featured</span>
          )}
        </div>

        {onAddToCart && (
          <button
            onClick={() => onAddToCart(listing.id)}
            disabled={isAdding || soldOut}
            aria-label={soldOut ? `${listing.title} is sold out` : `Add ${listing.title} to cart`}
            className="absolute bottom-2.5 right-2.5 h-11 px-4 rounded-full bg-primary-500 text-primary-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-primary-400 active:scale-95 transition-[background-color,transform] duration-200 disabled:cursor-not-allowed disabled:bg-white disabled:text-gray-600"
          >
            {!soldOut && (isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />)}
            {soldOut ? 'Sold out' : 'Add'}
          </button>
        )}
      </div>

      <div className="pt-3.5 flex-1 flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-semibold leading-snug line-clamp-2">
            <Link {...link} className="hover:text-primary-700 transition-colors">{listing.title}</Link>
          </h3>
          <p className="mt-0.5 font-display text-xl font-semibold text-primary-700">
            ₱{parseFloat(listing.price).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
            {listing.unit && listing.unit !== 'piece' && (
              <span className="ml-1 font-sans text-sm font-normal text-gray-500">per {listing.unit}</span>
            )}
          </p>
          <p className="mt-1 text-sm text-gray-600 truncate">{sellerName}</p>
          {details && <p className="text-sm text-gray-500 truncate">{details}</p>}
          {(listing.rating_count || 0) > 0 && (
            <p className="flex items-center gap-1 mt-1 text-sm text-gray-600">
              <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
              {parseFloat(listing.rating_avg || 0).toFixed(1)} ({listing.rating_count})
            </p>
          )}
        </div>
        {onReport && (!currentUser || listing.seller?.id !== currentUser.id) && (
          <button
            onClick={() => onReport(listing.id)}
            className="p-2 -mr-2 -mt-1 text-gray-400 hover:text-orange-500 transition-colors"
            title="Report listing"
            aria-label={`Report ${listing.title}`}
          >
            <Flag className="w-4 h-4" />
          </button>
        )}
      </div>
    </article>
  );
}

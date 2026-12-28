import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Store, Package, Minus, Plus, Loader2, Flag, Star, Archive, RotateCcw } from '../icons';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import StarRating from '../components/ui/StarRating';
import ImageViewer from '../components/ui/ImageViewer';
import ListingCard from '../components/marketplace/ListingCard';
import ReviewSummary from '../components/reviews/ReviewSummary';
import ReviewCard from '../components/reviews/ReviewCard';
import ReviewModal from '../components/reviews/ReviewModal';
import { formatStatus } from '../lib/formatStatus';

const CONDITION_LABELS = {
  new: 'New',
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
  used: 'Used',
};

const PHOTO_FRAME = 'relative aspect-[4/5] max-h-[58svh] w-full sm:max-h-none lg:aspect-auto lg:h-[min(46rem,calc(100vh-8.5rem))]';
const PHOTO_COLUMN = '-mx-4 sm:mx-0 lg:sticky lg:top-24 lg:self-start';
const ARROW = 'absolute top-1/2 -translate-y-1/2 w-11 h-11 bg-white rounded-full flex items-center justify-center hover:bg-primary-100 transition-colors';
const peso = (amount) => `₱${parseFloat(amount).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { state, pathname } = useLocation();
  const { isAuthenticated, user, role } = useAuth();
  const isAdmin = role === 'admin';
  const { addItem, items: cartItems } = useCart();
  const [listing, setListing] = useState(null);
  const [modReason, setModReason] = useState('');
  const [modLoading, setModLoading] = useState(false);
  const [modError, setModError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(null);
  const [more, setMore] = useState([]);
  const [buyVisible, setBuyVisible] = useState(true);
  const buyRef = useRef(null);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportError, setReportError] = useState('');
  const [reporting, setReporting] = useState(false);
  const [messageError, setMessageError] = useState('');
  const [messaging, setMessaging] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [reviewsSummary, setReviewsSummary] = useState(null);
  const [myReview, setMyReview] = useState(null);
  const [reviewsPagination, setReviewsPagination] = useState({ page: 1, limit: 5, total: 0, pages: 0 });
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

  useEffect(() => {
    const fetchListing = async () => {
      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get(`/marketplace/listings/slug/${slug}`);
        setListing(data.listing);
      } catch (err) {
        setError(err.response?.data?.error || 'Listing not found');
      } finally {
        setLoading(false);
      }
    };
    fetchListing();
  }, [slug]);

  // Other products to look at: the same shop first, then the rest of the marketplace
  useEffect(() => {
    if (!listing?.id) return;
    let cancelled = false;
    setSelectedImage(0);
    setQuantity(1);
    api.get('/marketplace/listings', { params: { limit: 20 } })
      .then(({ data }) => {
        if (cancelled) return;
        const others = (data.listings || []).filter((l) => l.id !== listing.id && l.quantity_available > 0);
        const sameShop = (l) => l.business && l.business.id === listing.business?.id;
        setMore([...others.filter(sameShop), ...others.filter((l) => !sameShop(l))].slice(0, 4));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [listing?.id, listing?.business?.id]);

  // On phones a buy bar appears once the main button has scrolled out of view
  useEffect(() => {
    if (!buyRef.current) return;
    const observer = new IntersectionObserver(([entry]) => setBuyVisible(entry.isIntersecting), { rootMargin: '-88px 0px -60px' });
    observer.observe(buyRef.current);
    return () => observer.disconnect();
  }, [listing?.id, loading]);

  const fetchReviews = useCallback(async (listingId, page = 1) => {
    if (!listingId) return;
    setReviewsLoading(true);
    try {
      const { data } = await api.get(`/reviews/listing/${listingId}`, {
        params: { page, limit: 5 },
      });
      setReviews(data.reviews || []);
      setReviewsSummary(data.summary);
      setMyReview(data.myReview);
      setReviewsPagination(data.pagination);
    } catch (err) {
      console.error('Error fetching reviews:', err);
    } finally {
      setReviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (listing?.id) fetchReviews(listing.id, 1);
  }, [listing?.id, fetchReviews]);

  const askToLogIn = (reason) => navigate('/login', { state: { from: pathname, reason } });

  const handleReviewClick = () => {
    if (!isAuthenticated) {
      askToLogIn('Log in to write a review.');
      return;
    }
    setShowReviewModal(true);
  };

  const handleReviewSaved = () => {
    fetchReviews(listing?.id, reviewsPagination.page);
  };

  const handleModerate = async (status) => {
    setModLoading(true);
    setModError('');
    try {
      await api.patch(`/marketplace/admin/listings/${listing.id}/status`, {
        status,
        reason: modReason.trim() || undefined,
      });
      setListing((l) => ({ ...l, status }));
      setModReason('');
    } catch (err) {
      setModError(err.response?.data?.error || 'Failed to update listing status.');
    } finally {
      setModLoading(false);
    }
  };

  const handleFeatureToggle = async () => {
    setModLoading(true);
    setModError('');
    try {
      await api.patch(`/marketplace/admin/listings/${listing.id}/feature`, { featured: !listing.is_featured });
      setListing((l) => ({ ...l, is_featured: !l.is_featured }));
    } catch (err) {
      setModError(err.response?.data?.error || 'Failed to update featured status.');
    } finally {
      setModLoading(false);
    }
  };

  const handleAddToCart = async () => {
    if (!isAuthenticated) {
      askToLogIn(`Log in to buy ${listing.title}. We'll bring you straight back.`);
      return;
    }
    setAddingToCart(true);
    await addItem(listing.id, quantity);
    setAddingToCart(false);
  };

  const handleBuyNow = async () => {
    if (!isAuthenticated) {
      askToLogIn(`Log in to buy ${listing.title}. We'll bring you straight back.`);
      return;
    }
    setAddingToCart(true);
    const result = await addItem(listing.id, quantity, { showCart: false });
    setAddingToCart(false);
    if (result.success && result.cartItem) {
      sessionStorage.setItem('checkoutItems', JSON.stringify([result.cartItem.id]));
      navigate('/checkout');
    }
  };

  const handleMessageSeller = async () => {
    if (!isAuthenticated) {
      askToLogIn('Log in to message the seller.');
      return;
    }
    setMessaging(true);
    setMessageError('');
    try {
      const { data } = await api.post('/messages/conversations', { recipientId: seller.id });
      navigate(`/dashboard/messages/${data.conversation.id}`);
    } catch (err) {
      if (err?.response?.status === 401) {
        askToLogIn('Please log in to continue.');
        return;
      }
      setMessageError(err?.response?.data?.error || 'Failed to start conversation');
    } finally {
      setMessaging(false);
    }
  };

  const openReport = () => {
    if (!isAuthenticated) {
      askToLogIn('Please log in to continue.');
      return;
    }
    setReportReason('');
    setReportDescription('');
    setReportError('');
    setShowReport(true);
  };

  const handleReport = async (e) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    setReporting(true);
    setReportError('');
    try {
      await api.post('/forum/report', {
        targetType: 'listing',
        targetId: listing.id,
        reason: reportReason.trim(),
        description: reportDescription.trim() || undefined,
      });
      setShowReport(false);
    } catch (err) {
      if (err?.response?.status === 401) {
        askToLogIn('Please log in to continue.');
        return;
      }
      setReportError(err?.response?.data?.error || 'Failed to submit report. Please try again.');
    } finally {
      setReporting(false);
    }
  };

  const images = listing?.listing_images || [];
  const seller = listing?.seller;
  const business = listing?.business;

  // How many of this item the buyer already has in their cart (stock is only taken at checkout).
  const inCartQty = cartItems
    .filter((item) => item.listing?.id === listing?.id)
    .reduce((sum, item) => sum + (item.quantity || 0), 0);

  // Stock this buyer's own unpaid order is holding. It is still theirs to buy: checking out
  // again replaces that order.
  const viewerHold = listing?.viewer_hold || null;
  const availableQty = (listing?.quantity_available || 0) + (viewerHold?.quantity || 0);

  const city = listing?.city || business?.city || seller?.city;
  const pickupPlace = [business?.name || (seller && `${seller.first_name} ${seller.last_name}`), business?.address, city]
    .filter((part, i, parts) => part && !parts.slice(0, i).some((earlier) => earlier?.includes(part)))
    .join(', ');
  const canBuy = !isAdmin && availableQty > 0;

  if (loading) {
    // Same outer structure as the loaded page below, so the photo that grew out of the
    // product card stays in place while the details arrive.
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8 pb-20">
          <div className="h-12" />
          <div className="grid lg:grid-cols-[11fr_9fr] gap-6 lg:gap-14">
            <div className={PHOTO_COLUMN}>
              <div data-product-photo style={{ viewTransitionName: 'product-photo' }} className="bg-primary-50 sm:rounded-3xl overflow-hidden">
                <div className={PHOTO_FRAME}>
                  {state?.photo ? <img src={state.photo} alt="" className="w-full h-full object-cover" /> : <div className="skeleton w-full h-full" />}
                </div>
              </div>
            </div>
            <div role="status" aria-label="Loading product" className="space-y-5 pt-2">
              <div className="skeleton h-12 w-3/4 rounded-xl" />
              <div className="skeleton h-9 w-1/4 rounded-xl" />
              <div className="skeleton h-[52px] mt-10 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h1 className="text-3xl sm:text-4xl font-semibold text-gray-900">Product Not Found</h1>
          <p className="mt-2 text-gray-500">{error}</p>
          <Link to="/marketplace" className="mt-6 inline-block">
            <Button>Back to Marketplace</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8 pb-20 sm:pb-28">
        <nav aria-label="Breadcrumb" className="h-12 flex items-center gap-2 text-[15px] text-gray-600 whitespace-nowrap">
          <Link to="/marketplace" className="py-2 hover:underline underline-offset-4">Marketplace</Link>
          {listing.category && (
            <>
              <span aria-hidden="true">/</span>
              <Link to={`/marketplace?category=${listing.category.id}`} className="py-2 truncate hover:underline underline-offset-4">{listing.category.name}</Link>
            </>
          )}
        </nav>

        <div className="grid lg:grid-cols-[11fr_9fr] gap-6 lg:gap-14">
          <div className={PHOTO_COLUMN}>
            <div data-product-photo style={{ viewTransitionName: 'product-photo' }} className="bg-primary-50 sm:rounded-3xl overflow-hidden">
              <div className={PHOTO_FRAME}>
                {images.length > 0 ? (
                  <button onClick={() => setViewerIndex(selectedImage)} aria-label="See the whole photo" className="block w-full h-full cursor-zoom-in">
                    <img src={images[selectedImage]?.image_url} alt={listing.title} className="w-full h-full object-cover" />
                  </button>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package className="w-24 h-24 text-primary-300" />
                  </div>
                )}
                {images.length > 1 && (
                  <>
                    <button onClick={() => setSelectedImage((i) => (i > 0 ? i - 1 : images.length - 1))} aria-label="Previous photo" className={`${ARROW} left-3`}>
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button onClick={() => setSelectedImage((i) => (i < images.length - 1 ? i + 1 : 0))} aria-label="Next photo" className={`${ARROW} right-3`}>
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {images.length > 1 && (
              <div className="mt-3 px-4 sm:px-0 flex gap-2 overflow-x-auto pb-2">
                {images.map((img, i) => (
                  <button
                    key={img.id}
                    onClick={() => setSelectedImage(i)}
                    aria-label={`Photo ${i + 1}`}
                    aria-current={selectedImage === i}
                    className={`shrink-0 w-16 h-20 rounded-xl overflow-hidden transition-opacity ${
                      selectedImage === i ? 'ring-2 ring-primary-950 ring-inset p-1' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img.image_url} alt="" className="w-full h-full object-cover rounded-lg" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:pt-2">
            <h1 className="text-4xl sm:text-5xl xl:text-6xl font-semibold leading-[1.02]">{listing.title}</h1>
            <p className="mt-3 font-display text-3xl sm:text-4xl font-semibold tabular-nums">
              {peso(listing.price)}
              {listing.unit && listing.unit !== 'piece' && <span className="ml-2 font-sans text-lg font-normal text-gray-600">per {listing.unit}</span>}
              {parseFloat(listing.original_price) > listing.price && <s className="ml-3 font-sans text-xl font-normal text-gray-600">{peso(listing.original_price)}</s>}
            </p>
            {listing.rating_count > 0 && (
              <a href="#reviews" className="mt-2 inline-flex items-center gap-2 py-1 hover:underline underline-offset-4">
                <StarRating value={parseFloat(listing.rating_avg) || 0} size="sm" />
                {(parseFloat(listing.rating_avg) || 0).toFixed(1)} from {listing.rating_count} review{listing.rating_count === 1 ? '' : 's'}
              </a>
            )}
            <p className="mt-4 text-lg leading-relaxed">
              {pickupPlace && <><span className="font-semibold">Pick up at {pickupPlace}.</span>{' '}</>}
              Pay cash when you collect it.
            </p>

            <div className="mt-6 space-y-6">
            {/* Admin moderation (replaces the purchase card for admins) */}
            {isAdmin && (
              <Card>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-semibold text-gray-900">Moderation</h3>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={listing.status === 'active' ? 'success' : listing.status === 'archived' ? 'warning' : 'neutral'}>
                      {formatStatus(listing.status)}
                    </Badge>
                    {listing.is_featured && <Badge variant="warning">Featured</Badge>}
                  </div>
                </div>
                {modError && <p className="mb-3 text-sm text-red-600">{modError}</p>}
                {listing.status !== 'archived' && (
                  <textarea
                    rows={2}
                    value={modReason}
                    onChange={(e) => setModReason(e.target.value)}
                    placeholder="Reason (optional), e.g., Reported for misleading content..."
                    className="field w-full mb-3 resize-none"
                  />
                )}
                <div className="flex gap-3">
                  {listing.status === 'archived' ? (
                    <Button className="flex-1" onClick={() => handleModerate('active')} disabled={modLoading}>
                      {modLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                      Restore listing
                    </Button>
                  ) : (
                    <Button className="flex-1" onClick={() => handleModerate('archived')} disabled={modLoading}>
                      {modLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
                      Archive listing
                    </Button>
                  )}
                  <Button className="flex-1" variant="outline" onClick={handleFeatureToggle} disabled={modLoading}>
                    <Star className={`w-4 h-4`} weight={listing.is_featured ? 'fill' : undefined} />
                    {listing.is_featured ? 'Unfeature' : 'Feature'}
                  </Button>
                </div>
                <Link to="/admin/listings" className="mt-3 inline-block text-sm text-primary-600 hover:underline">
                  Back to moderation
                </Link>
              </Card>
            )}

            {viewerHold && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Your unpaid order is holding {viewerHold.quantity} of this item.{' '}
                <Link to={`/orders/${viewerHold.order_id}`} className="font-medium text-amber-900 underline">
                  Finish paying
                </Link>
              </div>
            )}

            {!isAdmin && availableQty < 1 && <p className="text-lg font-semibold">Sold out</p>}
            {canBuy && (
              <div>
                <div className="flex items-center gap-4">
                  <div role="group" aria-label="Quantity" className="flex items-center rounded-full border border-gray-300 bg-white">
                    <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity <= 1} aria-label="One fewer" className="w-12 h-12 flex items-center justify-center rounded-full hover:bg-gray-100 disabled:opacity-40 transition-colors">
                      <Minus className="w-4 h-4" />
                    </button>
                    <span aria-live="polite" className="w-8 text-center text-lg font-semibold tabular-nums">{quantity}</span>
                    <button
                      onClick={() => setQuantity((q) => Math.min(Math.max(1, availableQty - inCartQty), q + 1))}
                      disabled={quantity >= availableQty - inCartQty}
                      aria-label="One more"
                      className="w-12 h-12 flex items-center justify-center rounded-full hover:bg-gray-100 disabled:opacity-40 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <span className="text-gray-600">
                    {inCartQty > 0 ? `${inCartQty} in your cart, ${availableQty} available` : `${availableQty} available`}
                  </span>
                </div>
                <div ref={buyRef} className="mt-5 flex flex-col sm:flex-row gap-3">
                  <Button size="lg" className="flex-1 min-h-[52px] font-semibold" onClick={handleAddToCart} disabled={addingToCart}>
                    {addingToCart && <Loader2 className="w-5 h-5 animate-spin" />}
                    Add to cart{quantity > 1 && `, ${peso(listing.price * quantity)}`}
                  </Button>
                  <Button size="lg" variant="outline" className="flex-1 min-h-[52px] font-semibold !border-primary-950 !text-primary-950" onClick={handleBuyNow} disabled={addingToCart}>
                    Buy now
                  </Button>
                </div>
              </div>
            )}
            </div>

            <div className="mt-10 border-t border-gray-300 pt-6">
              <p className="text-lg leading-relaxed whitespace-pre-wrap">{listing.description}</p>
              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
                {[
                  ['Condition', CONDITION_LABELS[listing.condition] || listing.condition],
                  ['Material', listing.material_type],
                  ['Weight', listing.weight_kg && `${listing.weight_kg} kg`],
                ].filter(([, value]) => value).map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-gray-600">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {(business || seller) && (
              <div className="mt-8 border-t border-gray-300 pt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
                {business?.logo_url || seller?.avatar_url ? (
                  <img src={business?.logo_url || seller.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover" />
                ) : (
                  <span className="w-14 h-14 rounded-full bg-primary-100 text-primary-950 flex items-center justify-center"><Store className="w-6 h-6" /></span>
                )}
                <div className="flex-1 min-w-[9rem]">
                  {business ? (
                    <Link to={`/establishments/${business.slug}`} className="font-display text-xl font-semibold hover:underline underline-offset-4 decoration-2">{business.name}</Link>
                  ) : (
                    <p className="font-display text-xl font-semibold">{seller.first_name} {seller.last_name}</p>
                  )}
                  <p className="text-gray-600">
                    {business?.rating_count > 0
                      ? `${parseFloat(business.rating_avg).toFixed(1)} stars from ${business.rating_count} shop review${business.rating_count === 1 ? '' : 's'}`
                      : city}
                  </p>
                </div>
                {seller && (!user || seller.id !== user.id) && (
                  <Button variant="outline" className="min-h-[44px]" onClick={handleMessageSeller} disabled={messaging}>
                    {messaging && <Loader2 className="w-4 h-4 animate-spin" />}
                    Message seller
                  </Button>
                )}
                {messageError && <p className="w-full text-red-600">{messageError}</p>}
              </div>
            )}

            {(!user || listing.seller?.id !== user.id) && (
              <button onClick={openReport} className="mt-6 min-h-[44px] inline-flex items-center gap-2 text-[15px] text-gray-600 hover:text-gray-950 underline underline-offset-4">
                <Flag className="w-4 h-4" />
                Report this listing
              </button>
            )}
          </div>
        </div>

        <section id="reviews" className="scroll-mt-24 mt-16 sm:mt-24 max-w-3xl">
            <div className="flex flex-wrap items-center justify-between mb-5 gap-3">
              <h2 className="text-3xl sm:text-4xl font-semibold">Reviews</h2>
              <Button variant="outline" className="min-h-[44px]" onClick={handleReviewClick}>
                {myReview ? 'Edit your review' : 'Write a review'}
              </Button>
            </div>

            {reviewsLoading && reviews.length === 0 ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 text-primary-600 animate-spin" />
              </div>
            ) : (
              <>
                {/* The star breakdown only says something once there are a few reviews */}
                {reviewsPagination.total >= 5 && <ReviewSummary summary={reviewsSummary} />}

                <div className="border-t border-gray-300 pt-2">
                  {reviews.length === 0 ? (
                    <p className="text-lg text-gray-600 py-4">No reviews yet.</p>
                  ) : (
                    reviews.map((review) => <ReviewCard key={review.id} review={review} />)
                  )}
                </div>

                {reviewsPagination.pages > 1 && (
                  <div className="flex items-center justify-between pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fetchReviews(listing.id, reviewsPagination.page - 1)}
                      disabled={reviewsPagination.page <= 1 || reviewsLoading}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Previous
                    </Button>
                    <span className="text-sm text-gray-500">
                      Page {reviewsPagination.page} of {reviewsPagination.pages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fetchReviews(listing.id, reviewsPagination.page + 1)}
                      disabled={reviewsPagination.page >= reviewsPagination.pages || reviewsLoading}
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </>
            )}
        </section>

        {more.length > 0 && (
          <section className="mt-16 sm:mt-24">
            <h2 className="text-3xl sm:text-4xl font-semibold mb-7">More to look at</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-10">
              {more.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}
      </div>

      {canBuy && (
        <div
          inert={buyVisible}
          className={`lg:hidden fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white border-t border-gray-200 transition-transform duration-300 ease-out-expo ${buyVisible ? 'translate-y-full' : ''}`}
        >
          <p className="flex-1 min-w-0">
            <span className="block truncate text-sm text-gray-600">{listing.title}</span>
            <span className="font-display text-xl font-semibold tabular-nums">{peso(listing.price * quantity)}</span>
          </p>
          <Button size="lg" className="min-h-[52px] font-semibold" onClick={handleAddToCart} disabled={addingToCart}>
            {addingToCart && <Loader2 className="w-5 h-5 animate-spin" />}
            Add to cart
          </Button>
        </div>
      )}

      <ImageViewer images={images.map((img) => img.image_url)} index={viewerIndex} onClose={() => setViewerIndex(null)} />

      <ReviewModal
        open={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        listingId={listing.id}
        businessName={listing.title}
        existingReview={myReview}
        onSaved={handleReviewSaved}
      />

      <Modal open={showReport} onClose={() => setShowReport(false)} title="Report Listing">
        <form onSubmit={handleReport} className="space-y-4">
          {reportError && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {reportError}
            </p>
          )}
          <div>
            <label className="block text-[15px] font-medium text-gray-900 mb-1">Reason</label>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="field w-full"
              required
            >
              <option value="">Select a reason...</option>
              <option value="spam">Spam</option>
              <option value="harassment">Harassment</option>
              <option value="misinformation">Misinformation</option>
              <option value="inappropriate">Inappropriate Content</option>
              <option value="off-topic">Off-Topic</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-[15px] font-medium text-gray-900 mb-1">Additional Details (optional)</label>
            <textarea
              value={reportDescription}
              onChange={(e) => setReportDescription(e.target.value)}
              rows={3}
              className="field w-full"
              placeholder="Provide more context..."
            />
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setShowReport(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={reporting || !reportReason.trim()}>
              {reporting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Flag className="w-4 h-4 mr-2" />}
              Submit Report
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

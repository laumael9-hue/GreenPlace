import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock, AlertTriangle, Recycle, X } from '../../icons';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import ListingCard from '../../components/marketplace/ListingCard';
import StoreCard from '../../components/marketplace/StoreCard';
import ProductSearch from '../../components/layout/ProductSearch';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { formatStatus, formatDropOffStatus } from '../../lib/formatStatus';

const orderStatusVariant = {
  completed: 'success', confirmed: 'info', processing: 'info', ready_for_pickup: 'ready',
  pending: 'warning', cancelled: 'danger', refunded: 'danger',
};
const dropOffStatusVariant = {
  processed: 'success', completed: 'success', received: 'info', in_transit: 'info',
  scheduled: 'warning', pending: 'warning', cancelled: 'danger',
};

const formatDate = (d) =>
  new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

function SectionHeader({ title, actionTo, actionLabel = 'See all' }) {
  return (
    <div className="flex items-baseline justify-between gap-4 mb-5">
      <h2 className="text-2xl sm:text-3xl font-semibold">{title}</h2>
      {actionTo && (
        <Link to={actionTo} className="shrink-0 py-2 font-medium underline underline-offset-4 decoration-2 decoration-primary-500 hover:text-primary-700">{actionLabel}</Link>
      )}
    </div>
  );
}

function RowSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8">
      {[...Array(count)].map((_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[4/5] bg-gray-200 rounded-2xl" />
          <div className="mt-4 h-4 bg-gray-200 rounded w-3/4" />
        </div>
      ))}
    </div>
  );
}

function BecomeBusinessCard() {
  const { profile } = useAuth();
  const dismissKey = `greenplace_biz_cta_dismissed_${profile?.id}`;
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(dismissKey) === '1'
  );

  const dismiss = () => {
    localStorage.setItem(dismissKey, '1');
    setDismissed(true);
  };

  useEffect(() => {
    let cancelled = false;
    const checkBusiness = async () => {
      try {
        const { data } = await api.get('/businesses/my');
        if (!cancelled) setBusiness(data.business || null);
      } catch {
        if (!cancelled) setBusiness(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    checkBusiness();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return <div className="h-24 card animate-pulse" />;
  }

  if (!business) {
    if (dismissed) return null;
    return (
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 bg-primary-100 rounded-3xl">
        <button
          onClick={dismiss}
          className="absolute top-2 right-2 sm:static sm:order-last w-11 h-11 shrink-0 flex items-center justify-center text-primary-950 hover:bg-white/60 rounded-full transition-colors"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="pr-8 sm:pr-0 sm:flex-1">
          <div>
            <h3 className="text-xl font-semibold text-primary-950">Sell on GreenPlace</h3>
            <p className="text-sm text-gray-600 mt-1">
              List your products, manage orders and accept drop-offs. We review every shop before it opens.
            </p>
          </div>
        </div>
        <Link to="/dashboard/register-business" className="shrink-0">
          <Button>
            Open a shop
          </Button>
        </Link>
      </div>
    );
  }

  if (business.status === 'pending') {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-amber-50 rounded-2xl border border-amber-200">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Application Under Review</h3>
            <p className="text-sm text-gray-600 mt-1">
              Your application for <strong>{business.name}</strong> is being reviewed. You can keep using GreenPlace as a resident in the meantime.
            </p>
          </div>
        </div>
        <Link to="/dashboard/register-business" className="shrink-0">
          <Button variant="outline">View Application</Button>
        </Link>
      </div>
    );
  }

  if (business.status === 'rejected') {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-red-50 rounded-2xl border border-red-200">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6 text-red-700" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Application Needs Attention</h3>
            <p className="text-sm text-gray-600 mt-1">
              {business.rejection_reason
                ? business.rejection_reason
                : 'Your application for ' + business.name + ' was not approved.'}
            </p>
          </div>
        </div>
        <Link to="/dashboard/register-business" className="shrink-0">
          <Button>Reapply</Button>
        </Link>
      </div>
    );
  }

  return null;
}

export default function ResidentDashboard() {
  const { profile } = useAuth();
  const { addItem } = useCart();

  const [stores, setStores] = useState([]);
  const [picks, setPicks] = useState([]);
  const [recommendedPersonalized, setRecommendedPersonalized] = useState(false);
  const [orders, setOrders] = useState([]);
  const [readyOrder, setReadyOrder] = useState(null);
  const [dropOffs, setDropOffs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingToCart, setAddingToCart] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      const safeGet = async (url, params) => {
        try {
          const { data } = await api.get(url, { params });
          return data;
        } catch (err) {
          console.error(`Failed to fetch ${url}:`, err);
          return null;
        }
      };

      const hasLocation = profile?.latitude && profile?.longitude;

      const [
        storeData, recData, featData, orderData, dropOffData, readyData,
      ] = await Promise.all([
        hasLocation
          ? safeGet('/businesses/public/recommendations', { latitude: profile.latitude, longitude: profile.longitude, limit: 8 })
          : safeGet('/businesses/public', { limit: 8 }),
        safeGet('/marketplace/listings/recommended', { limit: 8 }),
        safeGet('/marketplace/listings', { featured: 'true', limit: 8 }),
        safeGet('/orders', { limit: 3 }),
        safeGet('/drop-offs/my', { limit: 3 }),
        safeGet('/orders', { status: 'ready_for_pickup', limit: 1 }),
      ]);

      if (cancelled) return;

      // Stores: recommendations endpoint first, fall back to top-rated public list
      let storeList = storeData?.businesses || [];
      if (storeList.length === 0 && hasLocation) {
        const fallback = await safeGet('/businesses/public', { limit: 8 });
        storeList = fallback?.businesses || [];
      }

      setStores(storeList);
      // One shelf: recommendations first, then featured items not already shown
      const found = [...(recData?.listings || []), ...(featData?.listings || [])];
      setPicks(found.filter((l, n) => l.quantity_available > 0 && found.findIndex((o) => o.id === l.id) === n));
      setRecommendedPersonalized(!!recData?.personalized);
      setOrders(orderData?.orders || []);
      setReadyOrder(readyData?.orders?.[0] || null);
      setDropOffs(dropOffData?.dropOffs || []);
      setLoading(false);
    };

    fetchData();
    return () => { cancelled = true; };
  }, [profile]);

  const handleAddToCart = useCallback(async (listingId) => {
    setAddingToCart(listingId);
    await addItem(listingId, 1);
    setAddingToCart(null);
  }, [addItem]);

  return (
    <div className="space-y-12 sm:space-y-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <h1 className="text-[2.75rem] sm:text-6xl font-semibold leading-none tracking-[-0.035em]">Welcome back,<br />{profile?.first_name || 'neighbor'}</h1>
        <ProductSearch className="md:hidden" inputClassName="h-[52px] bg-gray-100" />
        <Link to="/establishments" className="self-start md:self-auto shrink-0"><Button size="lg"><Recycle className="w-5 h-5" /> Find a drop-off point</Button></Link>
      </div>

      {readyOrder && (
        <Link
          to={`/orders/${readyOrder.id}`}
          className="!mt-6 sm:!mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-x-6 gap-y-3 p-5 sm:px-8 sm:py-6 rounded-3xl bg-brand text-onbrand hover:bg-primary-300 transition-colors"
        >
          <span>
            <span className="block font-display text-2xl font-semibold tracking-tight text-balance">Your order is ready to pick up</span>
            <span className="block mt-1">{[readyOrder.business?.name, readyOrder.order_number].filter(Boolean).join(', ')}</span>
          </span>
          <span className="shrink-0 font-semibold underline underline-offset-4 decoration-2">View order</span>
        </Link>
      )}

      {(loading || picks.length > 0) && (
        <section>
          <SectionHeader title={recommendedPersonalized ? 'Picked for you' : 'In the marketplace'} actionTo="/marketplace" actionLabel="Shop all" />
          {loading ? <RowSkeleton /> : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-10">
              {/* full rows only */}
              {picks.slice(0, picks.length < 8 ? 4 : 8).map((listing) => (
                <ListingCard key={listing.id} listing={listing} onAddToCart={handleAddToCart} addingToCart={addingToCart} />
              ))}
            </div>
          )}
        </section>
      )}

      <div className="grid lg:grid-cols-2 gap-x-16 gap-y-12">
        <section>
          <SectionHeader title="Recent orders" actionTo={orders.length > 0 && '/orders'} />
          {loading ? (
            <div className="space-y-3">{[0, 1].map((n) => <div key={n} className="skeleton h-16 rounded-xl" />)}</div>
          ) : orders.length === 0 ? (
            <p className="text-gray-600">Nothing yet. Orders you place will show here.</p>
          ) : (
            <ul className="border-t border-gray-200">
              {orders.map(order => (
                <li key={order.id}>
                  <Link to={`/orders/${order.id}`} className="group flex items-center justify-between gap-4 py-4 border-b border-gray-200">
                    <span className="min-w-0">
                      <span className="block font-semibold truncate group-hover:underline underline-offset-4">
                        {order.items?.[0]?.title || order.order_number}
                        {order.items?.length > 1 && ` and ${order.items.length - 1} more`}
                      </span>
                      <span className="block text-gray-600 tabular-nums">₱{parseFloat(order.total || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 })}, {formatDate(order.created_at)}</span>
                    </span>
                    <Badge variant={orderStatusVariant[order.status] || 'neutral'}>{formatStatus(order.status)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionHeader title="Recent drop-offs" actionTo={dropOffs.length > 0 && '/drop-offs'} />
          {loading ? (
            <div className="space-y-3">{[0, 1].map((n) => <div key={n} className="skeleton h-16 rounded-xl" />)}</div>
          ) : dropOffs.length === 0 ? (
            <p className="text-gray-600">Nothing yet. <Link to="/establishments" className="text-gray-950 font-medium underline underline-offset-4 decoration-2 decoration-primary-500">Find a place that takes your recyclables</Link></p>
          ) : (
            <ul className="border-t border-gray-200">
              {dropOffs.map(d => (
                <li key={d.id} className="flex items-center justify-between gap-4 py-4 border-b border-gray-200">
                  <span className="min-w-0">
                    <span className="block font-semibold truncate">{d.business?.name || 'Establishment'}</span>
                    <span className="block text-gray-600">{d.reference_number}, {formatDate(d.created_at)}</span>
                  </span>
                  <Badge variant={dropOffStatusVariant[d.status] || 'neutral'}>{formatDropOffStatus(d.status)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {!loading && stores.length > 0 && (
        <section>
          <SectionHeader title={profile?.latitude ? 'Shops near you' : 'Shops and drop-off places'} actionTo="/establishments" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {stores.slice(0, 4).map((biz) => <StoreCard key={biz.id} business={biz} />)}
          </div>
        </section>
      )}

      <BecomeBusinessCard />
    </div>
  );
}

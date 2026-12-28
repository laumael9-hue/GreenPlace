import { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import L from 'leaflet';
import { Loader2, Package, AlertCircle } from 'lucide-react';
import api from '../lib/api';
import { useCart } from '../context/CartContext';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import PageHeader from '../components/layout/PageHeader';

const PICKUP_TIMES = [
  { value: 'morning', label: 'Morning', hours: '8 AM to 12 PM' },
  { value: 'afternoon', label: 'Afternoon', hours: '1 PM to 5 PM' },
  { value: 'evening', label: 'Evening', hours: '6 PM to 9 PM' },
];
const OPTION = 'relative flex items-center gap-3 min-h-[60px] px-4 rounded-xl border border-gray-300 bg-white cursor-pointer hover:border-gray-500 transition-[border-color,box-shadow] duration-200 has-[:checked]:border-primary-600 has-[:checked]:shadow-[inset_0_0_0_1px_theme(colors.primary.600)]';
const peso = (amount) => `₱${parseFloat(amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const pickupIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

export default function Checkout() {
  const navigate = useNavigate();
  const { items, refresh } = useCart();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash_on_pickup');

  // Pickup date/time defaults
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 30);

  const [preferredPickupDate, setPreferredPickupDate] = useState(() => tomorrow.toISOString().split('T')[0]);
  const [preferredPickupTime, setPreferredPickupTime] = useState('morning');

  const [selectedIds] = useState(() => {
    const stored = sessionStorage.getItem('checkoutItems');
    return stored ? JSON.parse(stored) : [];
  });

  const selectedItems = useMemo(() => {
    return items.filter(item => selectedIds.includes(item.id));
  }, [items, selectedIds]);

  const storeGroups = useMemo(() => {
    const groups = {};
    selectedItems.forEach(item => {
      const listing = item.listing || {};
      const business = listing.business;
      const seller = listing.seller;
      const storeId = business?.id || seller?.id || 'unknown';
      const storeName = business?.name || (seller ? `${seller.first_name} ${seller.last_name}` : 'Unknown Seller');

      if (!groups[storeId]) {
        groups[storeId] = {
          storeId,
          storeName,
          storeAddress: business?.address || null,
          storeLatitude: business?.latitude ? parseFloat(business.latitude) : null,
          storeLongitude: business?.longitude ? parseFloat(business.longitude) : null,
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
  }, [selectedItems]);

  const subtotal = useMemo(() => {
    return storeGroups.reduce((sum, g) => sum + g.subtotal, 0);
  }, [storeGroups]);

  const paymentOptions = [
    { value: 'cash_on_pickup', label: 'Cash', note: 'When you pick it up' },
    { value: 'paymongo_gcash', label: 'GCash', note: 'Pay online now' },
    { value: 'paymongo_maya', label: 'Maya', note: 'Pay online now' },
  ];

  const isPayMongo = paymentMethod !== 'cash_on_pickup';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (selectedItems.length === 0) {
      setError('No items selected for checkout');
      return;
    }

    setLoading(true);
    try {
      const cartItemIds = selectedItems.map(item => item.id);
      const { data } = await api.post('/orders/checkout', {
        cartItemIds,
        notes: notes.trim() || undefined,
        paymentMethod,
        preferredPickupDate,
        preferredPickupTime,
      });

      const firstOrder = data.orders?.[0];

      if (data.requiresPayment && firstOrder) {
        // One order per shop. PayMongo pays one order at a time, so remember the others
        // and offer them on the success page ("Pay Now" on each order).
        const otherOrderIds = (data.orders || []).slice(1).map((o) => o.id);
        if (otherOrderIds.length > 0) {
          sessionStorage.setItem('unpaidOrderIds', JSON.stringify(otherOrderIds));
        } else {
          sessionStorage.removeItem('unpaidOrderIds');
        }

        let paymentData;
        try {
          ({ data: paymentData } = await api.post('/payments/checkout', { orderId: firstOrder.id }));
        } catch (payErr) {
          // The order exists; send the buyer to it with the reason and a "Try Payment Again" button.
          navigate(`/orders/${firstOrder.id}`, {
            state: { paymentError: payErr.response?.data?.error || 'Could not start the payment. Please try again.' },
          });
          return;
        }

        if (paymentData.already_paid) {
          navigate(`/payment/success?order_id=${firstOrder.id}`);
          return;
        }

        if (paymentData.checkout_url) {
          window.location.href = paymentData.checkout_url;
          return;
        }

        navigate(`/orders/${firstOrder.id}`, {
          state: { paymentError: 'PayMongo did not return a payment page. Please try again.' },
        });
        return;
      }

      sessionStorage.removeItem('checkoutItems');
      await refresh();

      if (firstOrder) {
        navigate(`/orders/${firstOrder.id}/success`, { state: { order: firstOrder } });
      } else {
        navigate('/orders');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to place order. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (selectedItems.length === 0 && items.length > 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <Card>
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900 mb-2">No items selected</h2>
              <p className="text-gray-500 mb-6">Go back to your cart and select items to checkout.</p>
              <Link to="/cart">
                <Button>Back to Cart</Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <Card>
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900 mb-2">Your cart is empty</h2>
              <p className="text-gray-500 mb-6">Browse the marketplace to find items.</p>
              <Link to="/marketplace">
                <Button>Browse Marketplace</Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  const payLabel = loading
    ? (isPayMongo ? 'Opening payment' : 'Placing order')
    : (isPayMongo ? 'Pay now' : 'Place order');

  return (
    <div className="min-h-screen bg-gray-50">
      <PageHeader title="Checkout">
        <Link to="/cart" className="self-start sm:self-auto min-h-[44px] inline-flex items-center font-semibold underline underline-offset-4 decoration-2 hover:decoration-4">Back to cart</Link>
      </PageHeader>

      <form onSubmit={handleSubmit} className="max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-32 lg:pb-24 grid lg:grid-cols-[1fr_24rem] gap-x-16 gap-y-10">
        <div className="space-y-12">
          {error && (
            <p role="alert" className="flex items-start gap-3 p-4 rounded-xl bg-red-50 text-red-800">
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" /> {error}
            </p>
          )}

          <fieldset>
            <legend className="font-display text-2xl font-semibold tracking-tight mb-4">When will you pick it up?</legend>
            <Input
              label="Day"
              type="date"
              required
              className="max-w-xs mb-5"
              value={preferredPickupDate}
              min={tomorrow.toISOString().split('T')[0]}
              max={maxDate.toISOString().split('T')[0]}
              onChange={(e) => setPreferredPickupDate(e.target.value)}
            />
            <div role="radiogroup" aria-label="Time" className="grid sm:grid-cols-3 gap-3">
              {PICKUP_TIMES.map(({ value, label, hours }) => (
                <label key={value} className={OPTION}>
                  <input type="radio" name="time" value={value} checked={preferredPickupTime === value} onChange={() => setPreferredPickupTime(value)} />
                  <span><span className="block font-semibold">{label}</span><span className="block text-sm text-gray-600">{hours}</span></span>
                </label>
              ))}
            </div>
            <p className="mt-3 text-gray-600">The shop will confirm the time with you.</p>
          </fieldset>

          <fieldset>
            <legend className="font-display text-2xl font-semibold tracking-tight mb-4">How will you pay?</legend>
            <div className="grid sm:grid-cols-3 gap-3">
              {paymentOptions.map(({ value, label, note }) => (
                <label key={value} className={OPTION}>
                  <input type="radio" name="payment" value={value} checked={paymentMethod === value} onChange={() => setPaymentMethod(value)} />
                  <span><span className="block font-semibold">{label}</span><span className="block text-sm text-gray-600">{note}</span></span>
                </label>
              ))}
            </div>
          </fieldset>

          <section>
            <h2 className="text-2xl font-semibold mb-1">Where to pick it up</h2>
            {storeGroups.map(group => (
              <div key={group.storeId} className="py-6 border-b border-gray-300 last:border-0">
                <div className="flex items-start justify-between gap-6">
                  <div>
                    <h3 className="text-lg font-semibold">{group.storeName}</h3>
                    <p className="text-gray-600">{group.storeAddress || 'Ask the seller for the address'}</p>
                  </div>
                  {group.storeAddress && (
                    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(group.storeAddress)}`} target="_blank" rel="noopener noreferrer" className="shrink-0 min-h-[44px] inline-flex items-center font-medium underline underline-offset-4 hover:text-primary-700">Directions</a>
                  )}
                </div>
                <ul className="mt-4 space-y-3">
                  {group.items.map(({ id, quantity, listing = {} }) => (
                    <li key={id} className="flex items-center gap-4">
                      <div className="w-14 h-[4.375rem] shrink-0 rounded-xl overflow-hidden bg-primary-50">
                        {listing.primary_image && <img src={listing.primary_image} alt="" className="w-full h-full object-cover" />}
                      </div>
                      <p className="flex-1 min-w-0 font-medium">{listing.title}{quantity > 1 && <span className="text-gray-600 font-normal"> × {quantity}</span>}</p>
                      <p className="font-semibold tabular-nums">{peso(listing.price * quantity)}</p>
                    </li>
                  ))}
                </ul>
                {group.storeLatitude && group.storeLongitude && (
                  <div className="hidden sm:block mt-5 h-48 relative isolate rounded-2xl overflow-hidden">
                    <MapContainer center={[group.storeLatitude, group.storeLongitude]} zoom={15} className="w-full h-full" zoomControl={false} attributionControl={false}>
                      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                      <Marker position={[group.storeLatitude, group.storeLongitude]} icon={pickupIcon} />
                    </MapContainer>
                  </div>
                )}
              </div>
            ))}
          </section>

          <div>
            <label htmlFor="checkout-notes" className="block font-display text-2xl font-semibold tracking-tight mb-4">Anything the shop should know?</label>
            <textarea id="checkout-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className="field w-full" />
          </div>
        </div>

        <div>
          <Card className="lg:sticky lg:top-28 !rounded-3xl">
            <h2 className="text-2xl font-semibold mb-5">Summary</h2>
            <dl className="space-y-3">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Items</dt>
                <dd className="tabular-nums">{selectedItems.reduce((sum, item) => sum + item.quantity, 0)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Pickup at the shop</dt>
                <dd>Free</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 pt-4 border-t border-gray-200">
                <dt className="font-semibold">Total</dt>
                <dd className="font-display text-3xl font-semibold tabular-nums">{peso(subtotal)}</dd>
              </div>
            </dl>
            <Button type="submit" size="lg" className="hidden lg:flex w-full mt-6" disabled={loading}>
              {loading && <Loader2 className="w-5 h-5 animate-spin" />}
              {payLabel}
            </Button>
            <p className="mt-4 text-[15px] text-gray-600">Bring your order number when you pick up.</p>
          </Card>
        </div>

        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white border-t border-gray-200">
          <p className="flex-1">
            <span className="block text-sm text-gray-600">Total</span>
            <span className="font-display text-xl font-semibold tabular-nums">{peso(subtotal)}</span>
          </p>
          <Button type="submit" size="lg" disabled={loading}>
            {loading && <Loader2 className="w-5 h-5 animate-spin" />}
            {payLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

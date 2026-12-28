import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Loader2, Package, ShoppingBag, AlertCircle, Plus } from 'lucide-react';
import api from '../../lib/api';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import NewOrderModal from './NewOrderModal';

const statusConfig = {
  pending: { variant: 'warning', label: 'Pending', dot: 'bg-amber-400' },
  confirmed: { variant: 'info', label: 'Confirmed', dot: 'bg-blue-400' },
  processing: { variant: 'info', label: 'Processing', dot: 'bg-blue-400' },
  ready_for_pickup: { variant: 'ready', label: 'Ready for Pickup', dot: 'bg-primary-500' },
  completed: { variant: 'success', label: 'Completed', dot: 'bg-green-400' },
  cancelled: { variant: 'danger', label: 'Cancelled', dot: 'bg-red-400' },
  refunded: { variant: 'danger', label: 'Refunded', dot: 'bg-red-400' },
};

const formatDay = (d) => new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });

export default function BusinessOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [filter, setFilter] = useState('');
  const [showNewOrder, setShowNewOrder] = useState(false);

  const fetchOrders = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 10 };
      if (filter) params.status = filter;
      const { data } = await api.get('/orders/business', { params });
      setOrders(data.orders || []);
      setPagination(data.pagination);
    } catch (err) {
      console.error('Failed to fetch orders:', err);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { fetchOrders(1); }, [fetchOrders]);

  const handlePageChange = (newPage) => {
    fetchOrders(newPage);
  };

  const filterOptions = [
    { value: '', label: 'All Orders' },
    { value: 'pending', label: 'Pending' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'processing', label: 'Processing' },
    { value: 'ready_for_pickup', label: 'Ready' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'refunded', label: 'Refunded' },
  ];

  const pendingCount = orders.filter(o => o.status === 'pending').length;
  const refundRequestCount = orders.filter(o => o.refund_status === 'requested').length;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl sm:text-4xl font-semibold text-gray-900">Incoming orders</h1>
        <Button onClick={() => setShowNewOrder(true)}>
          <Plus className="w-4 h-4" /> New order
        </Button>
      </div>

      <div className="max-w-5xl py-6">
        {pendingCount > 0 && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3 mb-6">
            <ClipboardList className="w-5 h-5 text-amber-600" />
            <p className="text-sm text-amber-700">
              You have <strong>{pendingCount}</strong> pending {pendingCount === 1 ? 'order' : 'orders'} awaiting confirmation.
            </p>
          </div>
        )}
        {refundRequestCount > 0 && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 mb-6">
            <AlertCircle className="w-5 h-5 text-red-600" />
            <p className="text-sm text-red-700">
              You have <strong>{refundRequestCount}</strong> refund {refundRequestCount === 1 ? 'request' : 'requests'} to review.
            </p>
          </div>
        )}

        {/* Filter */}
        <div className="glide flex gap-2 mb-6 overflow-x-auto pb-2 [scrollbar-width:none]">
          {filterOptions.map(opt => (
            <button
              key={opt.value}
              onClick={() => setFilter(opt.value)}
              className={`chip ${filter === opt.value ? 'is-active' : ''}`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
          </div>
        ) : orders.length === 0 ? (
          <Card>
            <div className="text-center py-12">
              <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900 mb-2">No orders yet</h2>
              <p className="text-gray-500 mb-6">When customers place orders, they will appear here.</p>
              <Link to="/marketplace">
                <Button>View Marketplace</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="grid gap-3">
            {orders.map(order => {
              const statusInfo = order.refund_status === 'refunded'
                ? statusConfig.refunded
                : statusConfig[order.status] || statusConfig.pending;
              const firstItem = order.items?.[0];
              const itemCount = order.items?.length || 0;
              const itemTitle = firstItem?.title || 'Item';
              const itemQty = firstItem?.quantity || 1;

              return (
                <Link key={order.id} to={`/orders/${order.id}`} state={{ fromBusinessOrders: true }}>
                  <Card padding={false} className="p-4 sm:p-5 hover:border-gray-400 transition-colors duration-200 group">
                    <div className="flex items-center gap-4 sm:gap-5">
                      <div className="w-20 aspect-[4/5] sm:w-24 bg-primary-50 rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                        {firstItem?.listing_image ? (
                          <img src={firstItem.listing_image} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-7 h-7 text-primary-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-x-6 gap-y-1.5">
                        <div className="flex-1 min-w-0">
                          <p className="flex flex-wrap items-center gap-2 font-medium">
                            <span className={`w-2.5 h-2.5 shrink-0 rounded-full ${statusInfo.dot}`} />
                            {statusInfo.label}
                            {order.refund_status === 'requested' && (
                              <span className="px-2.5 py-0.5 bg-red-50 text-red-700 text-sm rounded-full">Refund requested</span>
                            )}
                          </p>
                          <p className="mt-1 font-display text-xl font-semibold leading-snug group-hover:underline underline-offset-4 decoration-2">
                            {itemTitle}{itemQty > 1 && ` × ${itemQty}`}{itemCount > 1 && ` and ${itemCount - 1} more`}
                          </p>
                          <p className="mt-1 text-gray-600">
                            {[[order.buyer?.first_name, order.buyer?.last_name].filter(Boolean).join(' ') || order.guest_name || 'Walk-in', formatDay(order.created_at)].join(', ')}
                            {order.preferred_pickup_date && `. Pickup ${formatDay(order.preferred_pickup_date + 'T00:00:00')}`}
                          </p>
                          <p className="text-sm text-gray-600">{order.order_number}</p>
                        </div>
                        <p className="text-xl font-semibold tabular-nums">
                          ₱{parseFloat(order.total || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                        </p>
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}

            {/* Pagination */}
            {pagination.pages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-8">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                >
                  Previous
                </Button>
                <span className="text-sm text-gray-500">
                  Page {pagination.page} of {pagination.pages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.pages}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <NewOrderModal
        open={showNewOrder}
        onClose={() => setShowNewOrder(false)}
        onCreated={() => { setShowNewOrder(false); fetchOrders(1); }}
      />
    </div>
  );
}

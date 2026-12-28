import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Package } from 'lucide-react';
import api from '../lib/api';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';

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

export default function OrderHistory() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [filter, setFilter] = useState('');

  const fetchOrders = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 10 };
      if (filter) params.status = filter;
      const { data } = await api.get('/orders', { params });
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

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-primary-500 text-primary-950 rounded-3xl">
        <div className="px-5 sm:px-8 py-5 sm:py-8">
          <h1 className="text-4xl sm:text-5xl font-semibold leading-none">My orders</h1>
        </div>
      </div>

      <div className="max-w-5xl py-6">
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
          <div className="space-y-4" aria-label="Loading orders">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-gray-200/70 p-5 animate-pulse">
                <div className="flex items-center justify-between">
                  <div className="h-4 bg-gray-200 rounded w-40" />
                  <div className="h-5 bg-gray-200 rounded-full w-20" />
                </div>
                <div className="mt-4 flex gap-3">
                  <div className="w-14 h-14 bg-gray-200 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 bg-gray-200 rounded w-2/3" />
                    <div className="h-3 bg-gray-200 rounded w-1/3" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <Card>
            <div className="text-center py-12">
              <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900 mb-2">No orders yet</h2>
              <p className="text-gray-500 mb-6">Start shopping to see your orders here.</p>
              <Link to="/marketplace">
                <Button>Browse Marketplace</Button>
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
                <Link key={order.id} to={`/orders/${order.id}`}>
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
                          <p className="flex items-center gap-2 font-medium">
                            <span className={`w-2.5 h-2.5 shrink-0 rounded-full ${statusInfo.dot}`} />
                            {statusInfo.label}
                          </p>
                          <p className="mt-1 font-display text-xl font-semibold leading-snug group-hover:underline underline-offset-4 decoration-2">
                            {itemTitle}{itemQty > 1 && ` × ${itemQty}`}{itemCount > 1 && ` and ${itemCount - 1} more`}
                          </p>
                          <p className="mt-1 text-gray-600">
                            {order.business?.name || 'Individual seller'}, {formatDay(order.created_at)}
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
    </div>
  );
}

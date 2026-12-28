import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { ArrowRight, Clock } from 'lucide-react';
import StatCard from '../../components/ui/StatCard';
import Card, { CardHeader, CardTitle } from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';

function StatList({ rows }) {
  return (
    <dl className="divide-y divide-gray-200">
      {rows.map(([label, value, to]) => (
        <div key={label} className="flex items-baseline justify-between py-3 first:pt-0 last:pb-0">
          <dt className="text-gray-700">{to ? <Link to={to} className="hover:underline underline-offset-4">{label}</Link> : label}</dt>
          <dd className="font-display text-xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const defaultStats = {
  users: { total: 0, active: 0, inactive: 0, byRole: { residents: 0, businesses: 0, admins: 0 } },
  businesses: { total: 0, byStatus: { pending: 0, approved: 0, rejected: 0, suspended: 0 } },
  listings: { total: 0, byStatus: {} },
  orders: { total: 0, last30Days: 0 },
  dropOffs: { total: 0 },
  forum: { threads: 0, posts: 0 },
  queues: { pendingReports: 0, pendingDocuments: 0, pendingRefunds: 0, pendingBusinesses: 0 },
};

export default function AdminDashboard() {
  const [stats, setStats] = useState(defaultStats);
  const [pendingBusinesses, setPendingBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, pendingBizRes] = await Promise.allSettled([
        api.get('/admin/stats'),
        api.get('/businesses/admin?status=pending&limit=5'),
      ]);

      if (statsRes.status === 'fulfilled') {
        setStats({ ...defaultStats, ...statsRes.value.data.stats });
      }
      if (pendingBizRes.status === 'fulfilled') {
        setPendingBusinesses(pendingBizRes.value.data.businesses || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const biz = stats.businesses.byStatus;
  const roleStats = stats.users.byRole;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-semibold text-gray-900">Moderator Dashboard</h1>
        <p className="text-gray-500 mt-1">System overview and management.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Total Users"
          value={stats.users.total}
          change={`${stats.users.active} active`}
          changeType="up"
        />
        <StatCard
          label="Businesses"
          value={stats.businesses.total}
          change={`${biz.pending} pending approval`}
          changeType="neutral"
        />
        <StatCard
          label="Orders (30d)"
          value={stats.orders.last30Days}
          change={`${stats.orders.total} all time`}
          changeType="neutral"
        />
        <StatCard
          label="Drop-offs"
          value={stats.dropOffs.total}
          change={`${stats.listings.total} listings`}
          changeType="neutral"
        />
      </div>

      <Card>
        <h2 className="text-2xl font-semibold">Waiting for you</h2>
        <ul className="mt-3 grid sm:grid-cols-2 sm:gap-x-10">
          {[
            ['Businesses to approve', stats.queues.pendingBusinesses, '/admin/approvals'],
            ['Documents to verify', stats.queues.pendingDocuments, '/admin/approvals'],
            ['Open reports', stats.queues.pendingReports, '/admin/reports'],
            ['Refunds in progress', stats.queues.pendingRefunds],
          ].map(([label, count, to]) => {
            const row = (
              <>
                <span className={`grid h-9 min-w-[2.25rem] px-2 place-items-center rounded-full font-semibold tabular-nums ${count > 0 ? 'bg-primary-500 text-primary-950' : 'bg-gray-100 text-gray-600'}`}>{count}</span>
                <span className="font-medium">{label}</span>
              </>
            );
            const look = 'flex min-h-[60px] items-center gap-3 border-t border-gray-200';
            return <li key={label}>{to ? <Link to={to} className={`${look} hover:underline underline-offset-4`}>{row}</Link> : <div className={look}>{row}</div>}</li>;
          })}
        </ul>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Users by Role</CardTitle>
              <Link to="/admin/users" className="text-sm text-primary-700 hover:text-primary-900 font-medium flex items-center gap-1">
                Manage <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </CardHeader>
          <StatList rows={[
            ['Residents', roleStats.residents, '/admin/users?role=resident'],
            ['Businesses', roleStats.businesses, '/admin/users?role=business'],
            ['Moderators', roleStats.admins, '/admin/users?role=admin'],
            ['Inactive', stats.users.inactive],
          ]} />
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Pending Business Approvals</CardTitle>
              <Link to="/admin/approvals" className="text-sm text-primary-700 hover:text-primary-900 font-medium flex items-center gap-1">
                Review queue <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </CardHeader>
          {loading ? (
            <p className="text-sm text-gray-500 text-center py-8">Loading...</p>
          ) : pendingBusinesses.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">No pending business approvals.</p>
          ) : (
            <div className="space-y-3">
              {pendingBusinesses.map(b => (
                <div key={b.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{b.name}</p>
                    <p className="text-xs text-gray-500">{b.category} — {b.city}</p>
                  </div>
                  <Badge variant="warning">
                    <Clock className="w-3 h-3 mr-1" />
                    pending
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Business Stats</CardTitle>
              <Link to="/admin/businesses" className="text-sm text-primary-700 hover:text-primary-900 font-medium flex items-center gap-1">
                View all <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </CardHeader>
          <StatList rows={[
            ['Approved', biz.approved],
            ['Pending', biz.pending],
            ['Rejected', biz.rejected],
            ['Suspended', biz.suspended],
          ]} />
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Community</CardTitle>
              <Link to="/admin/forum" className="text-sm text-primary-700 hover:text-primary-900 font-medium flex items-center gap-1">
                Moderate <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </CardHeader>
          <StatList rows={[
            ['Forum threads', stats.forum.threads],
            ['Forum posts', stats.forum.posts],
            ['Listings', stats.listings.total],
          ]} />
        </Card>
      </div>
    </div>
  );
}

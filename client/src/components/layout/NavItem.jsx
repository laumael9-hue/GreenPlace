import { NavLink, useLocation } from 'react-router-dom';

export default function NavItem({ to, icon, label, badge }) {
  const { pathname, state } = useLocation();
  // Order detail lives at /orders/:id for both buyers and sellers. When opened
  // from Incoming Orders, highlight that item instead of "My Orders".
  const fromBusinessOrders = state?.fromBusinessOrders && pathname.startsWith('/orders/');
  const override =
    fromBusinessOrders && to === '/dashboard/orders' ? true
      : fromBusinessOrders && to === '/orders' ? false
      : null;
  return (
    <NavLink
      to={to}
      end={to === '/dashboard' || to === '/admin'}
      className={({ isActive }) =>
        `group relative flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[15px] font-medium transition-colors duration-200 ${
          (override ?? isActive)
            ? 'is-active bg-brand text-onbrand'
            : 'text-primary-100 hover:bg-white/10 hover:text-white'
        }`
      }
    >
      {icon}
      <span className="flex-1">{label}</span>
      {badge !== undefined && (
        <span key={badge} className="min-w-[1.5rem] text-center text-xs font-semibold bg-white text-primary-900 px-1.5 py-0.5 rounded-full animate-pop-in">
          {badge}
        </span>
      )}
    </NavLink>
  );
}

import { NavLink, useLocation } from 'react-router-dom';
import { IconContext } from '@phosphor-icons/react/dist/lib/context';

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
        `group relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[15px] font-medium transition-colors duration-200 ${
          (override ?? isActive)
            ? 'is-active bg-primary-100 text-gray-950'
            : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {/* The page you are on gets the solid icon */}
          <IconContext.Provider value={{ weight: (override ?? isActive) ? 'fill' : 'regular' }}>{icon}</IconContext.Provider>
          <span className="flex-1">{label}</span>
          {badge !== undefined && (
            <span key={badge} className="text-xs font-semibold bg-action text-onaction px-2 py-0.5 rounded-full animate-pop-in">
              {badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

import { NavLink } from 'react-router-dom';
import { Menu } from '../../icons';
import { getNavGroups } from './navConfig';

// Phone tab bar for signed-in pages. The menu items with a `short` label show here.
export default function TabBar({ role, onMenu }) {
  const tab = 'flex flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-medium transition-colors duration-200';
  return (
    <nav aria-label="Main" className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-white border-t border-gray-200 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-md h-[52px] grid grid-cols-5 gap-1">
        {getNavGroups(role).flatMap((g) => g.items).filter((i) => i.short).map(({ to, icon, short }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/dashboard' || to === '/admin'}
            className={({ isActive }) => `${tab} ${isActive ? 'bg-brand text-onbrand' : 'text-gray-600'}`}
          >
            {icon}
            {short}
          </NavLink>
        ))}
        <button onClick={onMenu} className={`${tab} text-gray-600`}>
          <Menu className="w-[22px] h-[22px]" />
          Menu
        </button>
      </div>
    </nav>
  );
}

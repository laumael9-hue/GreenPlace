import { Link, useLocation } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import NavItem from './NavItem';
import { useAuth } from '../../context/AuthContext';
import { useMessages } from '../../context/MessagesContext';
import { useNotifications } from '../../context/NotificationsContext';
import { getNavGroups, publicNavGroups } from './navConfig';
import Logo from '../ui/Logo';

export default function MobileMenu({ open, onClose }) {
  const { isAuthenticated, profile } = useAuth();
  const { unreadCount } = useMessages();
  const { unreadCount: notifCount } = useNotifications();
  const location = useLocation();
  const groups = isAuthenticated
    ? getNavGroups(profile?.role, unreadCount, notifCount)
    : publicNavGroups;
  const prevPath = useRef(location.pathname);

  useEffect(() => {
    if (!isAuthenticated && prevPath.current !== location.pathname && open) {
      onClose();
    }
    prevPath.current = location.pathname;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <div inert={!open} className={`fixed inset-0 z-50 lg:hidden transition-[visibility] duration-300 ${open ? 'visible' : 'invisible'}`}>
      <div className={`fixed inset-0 bg-black/40 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <div className={`fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl overflow-y-auto transition-transform duration-300 ease-out-expo ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-6 h-16 border-b border-gray-100">
          <Link to="/" onClick={onClose} className="flex items-center gap-2.5">
            <Logo />
          </Link>
        </div>
        <nav className="glide glide-block px-3 py-4 space-y-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-3 text-sm text-gray-500 mb-2">{group.label}</p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <div key={item.to}>
                    <NavItem {...item} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>
    </div>
  );
}

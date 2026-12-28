import { Link } from 'react-router-dom';
import NavItem from './NavItem';
import { useMessages } from '../../context/MessagesContext';
import { useNotifications } from '../../context/NotificationsContext';
import { getNavGroups } from './navConfig';
import Logo from '../ui/Logo';

export default function Sidebar({ role = 'resident' }) {
  const { unreadCount } = useMessages();
  const { unreadCount: notifCount } = useNotifications();
  const groups = getNavGroups(role, unreadCount, notifCount);

  return (
    <aside className="hidden lg:block w-[17.5rem] shrink-0 sticky top-0 h-screen p-3">
      <div className="h-full flex flex-col rounded-3xl bg-primary-900">
        <div className="flex items-center gap-2.5 px-6 pt-6 pb-4">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo tone="light" />
          </Link>
        </div>
        <nav className="glide glide-block flex-1 px-3 py-2 pb-4 space-y-5 overflow-y-auto [scrollbar-width:none]">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-3 text-sm text-primary-300 mb-2">{group.label}</p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavItem key={item.to} {...item} />
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
}

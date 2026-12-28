import { Link } from 'react-router-dom';
import { ArrowLeft } from '../../icons';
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
    <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-white border-r border-gray-200/70 sticky top-0 h-screen">
      <div className="flex items-center gap-2.5 px-6 h-16 border-b border-gray-100">
        <Link to="/" className="flex items-center gap-2.5">
          <Logo />
        </Link>
      </div>
      <nav className="glide glide-block flex-1 px-3 py-4 space-y-4 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-sm text-gray-500 mb-2">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="px-3 py-4 border-t border-gray-100">
        <Link
          to={role === 'admin' ? '/admin' : '/dashboard'}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[15px] font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          Back to App
        </Link>
      </div>
    </aside>
  );
}

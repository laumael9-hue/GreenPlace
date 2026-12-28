import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// Fades and lifts each page in when the route changes. Keyed by path so the
// animation replays on navigation; Messages keeps one key across conversations
// so switching chats does not remount the whole inbox. A product opened from its photo
// (lib/photoTransition.js) brings its own motion.
export default function PageTransition({ children }) {
  const { pathname, hash, state } = useLocation();
  const navigationType = useNavigationType();
  const key = pathname.startsWith('/dashboard/messages') ? '/dashboard/messages' : pathname;

  // A newly opened page starts at the top; Back and Forward keep the browser's position.
  useLayoutEffect(() => {
    if (navigationType !== 'POP' && !hash) window.scrollTo({ top: 0, behavior: 'instant' });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div key={key} className={state?.photo ? '' : 'animate-page-in'}>
      {children}
    </div>
  );
}

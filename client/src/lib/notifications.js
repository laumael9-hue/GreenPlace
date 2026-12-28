import {
  ClipboardList, Mail, Package, MessageCircle, Building2, Bell, Star,
} from 'lucide-react';

export const TYPE_META = {
  order: { icon: ClipboardList, classes: 'bg-primary-100 text-primary-800' },
  message: { icon: Mail, classes: 'bg-primary-100 text-primary-800' },
  drop_off: { icon: Package, classes: 'bg-primary-100 text-primary-800' },
  forum: { icon: MessageCircle, classes: 'bg-primary-100 text-primary-800' },
  business: { icon: Building2, classes: 'bg-primary-100 text-primary-800' },
  review: { icon: Star, classes: 'bg-primary-100 text-primary-800' },
  system: { icon: Bell, classes: 'bg-primary-100 text-primary-800' },
};

export const getTypeMeta = (type) => TYPE_META[type] || TYPE_META.system;

export const timeAgo = (iso) => {
  if (!iso) return '';
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
};

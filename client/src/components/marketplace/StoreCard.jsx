import { Link } from 'react-router-dom';
import { Star, MapPin, BadgeCheck } from 'lucide-react';
import Badge from '../ui/Badge';

export default function StoreCard({ business }) {
  if (!business) return null;

  return (
    <Link
      to={`/establishments/${business.slug}`}
      className="block bg-white rounded-2xl border border-gray-200 p-5 hover:border-gray-400 transition-colors"
    >
      <div className="flex gap-3">
        {business.logo_url ? (
          <img
            src={business.logo_url}
            alt={business.name}
            className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
          />
        ) : (
          <div className="w-12 h-12 bg-primary-100 text-primary-950 rounded-lg flex items-center justify-center flex-shrink-0 font-display text-lg font-semibold" aria-hidden="true">
            {business.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1">
            <h3 className="text-lg font-semibold leading-snug">{business.name}</h3>
            {business.is_verified && (
              <BadgeCheck className="w-4 h-4 text-primary-600 flex-shrink-0" />
            )}
          </div>
          <p className="text-sm text-gray-600">{business.category}</p>
          <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
            {(business.rating_count || 0) > 0 && (
              <span className="flex items-center gap-1">
                <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                {parseFloat(business.rating_avg || 0).toFixed(1)}
                <span>({business.rating_count})</span>
              </span>
            )}
            {business.distance_km != null && (
              <span className="flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {business.distance_km} km
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {business.accepts_drop_offs && (
          <Badge variant="success">Takes drop-offs</Badge>
        )}
        {business.has_marketplace && (
          <Badge variant="neutral">Sells products</Badge>
        )}
        {business.recommendation && (
          <Badge variant="warning">
            {Math.round(business.recommendation.score * 100)}% match
          </Badge>
        )}
      </div>
    </Link>
  );
}

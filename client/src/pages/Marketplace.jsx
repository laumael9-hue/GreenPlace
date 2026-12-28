import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import Button from '../components/ui/Button';
import PageHeader from '../components/layout/PageHeader';
import ListingCard from '../components/marketplace/ListingCard';

const CEBU_CITIES = [
  'Cebu City', 'Mandaue City', 'Lapu-Lapu City', 'Talisay City',
  'Minglanilla', 'Naga City', 'Consolacion', 'Liloan',
  'Compostela', 'Danao City', 'Tuburan', 'Carcar City',
];

const CONDITIONS = ['new', 'like_new', 'good', 'fair', 'used'];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'popular', label: 'Most Popular' },
  { value: 'rating', label: 'Top Rated' },
];

const CONDITION_LABELS = {
  new: 'New',
  like_new: 'Like New',
  good: 'Good',
  fair: 'Fair',
  used: 'Used',
};

const GRID = 'grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-10';
const FIELD = 'field w-full';

export default function Marketplace() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const [searchParams] = useSearchParams();
  const [listings, setListings] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [selectedCategory, setSelectedCategory] = useState(() => searchParams.get('category') || '');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedCondition, setSelectedCondition] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState(() => searchParams.get('sort') || 'newest');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [addingToCart, setAddingToCart] = useState(null);
  const debounceRef = useRef(null);
  // Everything in stock, known once an unfiltered search fits on one page
  const [catalog, setCatalog] = useState(null);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const { data } = await api.get('/marketplace/categories');
        setCategories(data.categories || []);
      } catch (err) {
        console.error('Failed to fetch categories:', err);
      }
    };
    fetchCategories();
  }, []);

  const fetchListings = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: 20,
        ...(search && { search }),
        ...(selectedCategory && { category: selectedCategory }),
        ...(selectedCity && { city: selectedCity }),
        ...(selectedCondition && { condition: selectedCondition }),
        ...(minPrice && { minPrice }),
        ...(maxPrice && { maxPrice }),
        sort: sortBy,
      };

      const { data } = await api.get('/marketplace/listings', { params });
      // Sold-out items go last
      const found = (data.listings || []).sort((a, b) => (a.quantity_available < 1) - (b.quantity_available < 1));
      setListings(found);
      if (Object.keys(params).length === 3 && data.pagination?.pages <= 1) setCatalog(found);
      setTotalPages(data.pagination?.pages || 1);
      setTotal(data.pagination?.total || 0);
    } catch (err) {
      console.error('Failed to fetch listings:', err);
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, selectedCategory, selectedCity, selectedCondition, minPrice, maxPrice, sortBy]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  useEffect(() => {
    setPage(1);
  }, [search, selectedCategory, selectedCity, selectedCondition, minPrice, maxPrice, sortBy]);

  const handleSearch = (value) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {}, 300);
  };

  const clearFilters = () => {
    setSearch('');
    setSelectedCategory('');
    setSelectedCity('');
    setSelectedCondition('');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('newest');
  };

  // Only offer categories that have something in them
  const shownCategories = catalog
    ? categories.filter((cat) => catalog.some((l) => l.category?.id === cat.id))
    : categories;

  const applied = [
    selectedCity && { label: selectedCity, clear: () => setSelectedCity('') },
    selectedCondition && { label: CONDITION_LABELS[selectedCondition], clear: () => setSelectedCondition('') },
    minPrice && { label: `From ₱${minPrice}`, clear: () => setMinPrice('') },
    maxPrice && { label: `Up to ₱${maxPrice}`, clear: () => setMaxPrice('') },
  ].filter(Boolean);

  const hasActiveFilters = selectedCategory || selectedCity || selectedCondition || minPrice || maxPrice;

  const handleAddToCart = async (listingId) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/marketplace${window.location.search}`, reason: "Log in to add this to your cart. We'll bring you straight back." } });
      return;
    }
    setAddingToCart(listingId);
    await addItem(listingId, 1);
    setAddingToCart(null);
  };

  const sortSelect = (className) => (
    <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort products" className={className}>
      {SORT_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <PageHeader title="Marketplace">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600 pointer-events-none" />
          <input
            type="search"
            aria-label="Search products"
            placeholder="Search products"
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full pl-12 pr-5 h-[52px] rounded-full border-0 outline-none focus:ring-2 focus:ring-primary-950 text-gray-900 bg-white placeholder-gray-600"
          />
        </div>
      </PageHeader>

      <div className="max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-20">
        {/* Categories swipe sideways on phones; sort and filters stay in reach */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-x-8 gap-y-3 mb-6">
          <div className="glide -mx-4 px-4 sm:mx-0 sm:px-0 flex sm:flex-wrap gap-2 overflow-x-auto [scrollbar-width:none]">
            {[{ id: '', name: 'All' }, ...shownCategories].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(selectedCategory === cat.id ? '' : cat.id)}
                aria-pressed={selectedCategory === cat.id}
                className={`chip ${selectedCategory === cat.id ? 'is-active' : ''}`}
              >
                {cat.name}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {sortSelect('field rounded-full font-medium flex-1 sm:flex-none')}
            <Button
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              variant="outline" className="h-12"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters{applied.length > 0 && ` (${applied.length})`}
            </Button>
          </div>
        </div>

        {/* Filters: a sheet from the bottom on phones, a row that eases open on larger screens */}
        <div
          onClick={() => setShowFilters(false)}
          className={`sm:hidden fixed inset-0 z-50 bg-primary-950/50 transition-opacity duration-300 ${showFilters ? '' : 'opacity-0 pointer-events-none'}`}
        />
        <div
          inert={!showFilters}
          className={`fixed inset-x-0 bottom-0 z-50 rounded-t-3xl bg-white transition-transform duration-500 ease-out-expo
            sm:static sm:z-auto sm:bg-transparent sm:rounded-none sm:grid sm:translate-y-0 sm:transition-[grid-template-rows,opacity] ${
            showFilters ? 'sm:grid-rows-[1fr] sm:opacity-100' : 'translate-y-full sm:grid-rows-[0fr] sm:opacity-0'
          }`}
        >
          <div className="overflow-hidden min-h-0">
            <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-1 sm:pt-1 sm:pb-8">
              <h2 className="sm:hidden mb-4 text-2xl font-semibold">Filters</h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="block col-span-2 sm:col-span-1">
                  <span className="block font-medium mb-1.5">City</span>
                  <select value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)} className={FIELD}>
                    <option value="">All cities</option>
                    {CEBU_CITIES.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                </label>
                <label className="block col-span-2 sm:col-span-1">
                  <span className="block font-medium mb-1.5">Condition</span>
                  <select value={selectedCondition} onChange={(e) => setSelectedCondition(e.target.value)} className={FIELD}>
                    <option value="">Any condition</option>
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>{CONDITION_LABELS[c]}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="block font-medium mb-1.5">Lowest price (₱)</span>
                  <input type="number" inputMode="numeric" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="0" className={FIELD} />
                </label>
                <label className="block">
                  <span className="block font-medium mb-1.5">Highest price (₱)</span>
                  <input type="number" inputMode="numeric" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Any" className={FIELD} />
                </label>
              </div>
              <Button size="lg" className="sm:hidden w-full mt-6 h-[52px]" onClick={() => setShowFilters(false)}>
                {total === 0 ? 'No products match' : `Show ${total} product${total === 1 ? '' : 's'}`}
              </Button>
            </div>
          </div>
        </div>

        {applied.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-2">
            {applied.map(({ label, clear }) => (
              <button key={label} onClick={clear} aria-label={`Remove filter: ${label}`} className="min-h-[44px] pl-4 pr-3 inline-flex items-center gap-2 rounded-full border border-primary-950 font-medium hover:bg-primary-50 transition-colors">
                {label} <X className="w-4 h-4" />
              </button>
            ))}
            <button onClick={clearFilters} className="min-h-[44px] px-3 font-medium underline underline-offset-4 hover:text-primary-700">Clear all</button>
          </div>
        )}
        <p className="sr-only" aria-live="polite">{loading ? 'Searching' : `${total} products found`}</p>

        {/* Listings Grid */}
        {/* Skeletons only for the first load; a new search dims the current results instead */}
        {loading && listings.length === 0 ? (
          <div className={`${GRID} animate-pulse`}>
            {[...Array(8)].map((_, i) => (
              <div key={i}>
                <div className="aspect-[4/5] bg-gray-200 rounded-2xl" />
                <div className="mt-4 h-4 bg-gray-200 rounded w-3/4" />
                <div className="mt-2.5 h-5 bg-gray-200 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div>
            <h2 className="text-3xl sm:text-4xl font-semibold">
              {search ? `Nothing found for “${search}”` : 'Nothing matches those filters'}
            </h2>
            {(search || hasActiveFilters) && (
              <Button size="lg" className="mt-5" onClick={clearFilters}>{search ? 'Clear search' : 'Clear filters'}</Button>
            )}
            {catalog?.length > 0 && (
              <>
                <h3 className="mt-14 mb-5 text-2xl font-semibold">You could look at these instead</h3>
                <div className={GRID}>
                  {catalog.slice(0, 4).map((listing) => (
                    <ListingCard key={listing.id} listing={listing} onAddToCart={handleAddToCart} addingToCart={addingToCart} />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            <div key={listings.map((l) => l.id).join()} className={`${GRID} stagger-in transition-opacity duration-300 ${loading ? 'opacity-50' : ''}`}>
              {listings.map((listing) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  onAddToCart={handleAddToCart}
                  addingToCart={addingToCart}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-8">
                <Button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  variant="outline"
                >
                  Previous
                </Button>
                <span className="text-sm text-gray-500">
                  Page {page} of {totalPages}
                </span>
                <Button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  variant="outline"
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </div>

    </div>
  );
}


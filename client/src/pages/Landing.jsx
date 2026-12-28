import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Leaf, MapPin, ShoppingBag, Users, Shield, Recycle, Check } from 'lucide-react';
import api from '../lib/api';
import ListingCard from '../components/marketplace/ListingCard';
import ContourArt from '../components/landing/ContourArt';

const SECTION = 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8';
const HEADING = 'text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.02]';
const BUTTON = 'inline-flex items-center justify-center min-h-[52px] px-7 rounded-full font-semibold transition-colors active:scale-[0.98]';
const BUTTON_DARK = `${BUTTON} bg-primary-950 text-white hover:bg-primary-900`;
const BUTTON_LINE = `${BUTTON} ring-2 ring-inset ring-primary-950 text-primary-950 hover:bg-primary-950 hover:text-white`;

// ============================================================
// HERO SECTION
// ============================================================

function HeroSection() {
  return (
    // Pulled up under the floating navbar so the green reaches the top of the screen
    <section className="-mt-[88px] pt-[88px] bg-primary-500 text-primary-950">
      <div className={`${SECTION} pt-10 sm:pt-16 pb-10 sm:pb-14`}>
        <h1 className="text-[11.8vw] sm:text-7xl lg:text-[7rem] font-semibold leading-[0.96] tracking-[-0.035em] animate-rise-in">
          Shop recycled.
          <br />
          Drop off the rest.
        </h1>
        <div className="mt-7 sm:mt-9 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-7">
          <p className="text-lg sm:text-xl max-w-xl leading-relaxed">
            Buy recycled and reusable goods from local shops, and find a place near you in Metro Cebu
            that takes your recyclables.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link to="/marketplace" className={BUTTON_DARK}>Browse the marketplace</Link>
            <Link to="/establishments" className={BUTTON_LINE}>Find a drop-off point</Link>
          </div>
        </div>
      </div>

      {/* Opens from a rounded frame to the full width of the screen as you scroll */}
      <img
        src="/images/hero-cebu-green.jpg"
        alt="Green coconut palms and hills overlooking the sea in Cebu"
        className="scroll-open block w-full h-[60vh] sm:h-[78vh] object-cover object-[center_62%]"
      />
    </section>
  );
}

// ============================================================
// LIVE LISTINGS
// ============================================================

function MarketplaceSection() {
  const [listings, setListings] = useState(null);

  useEffect(() => {
    api.get('/marketplace/listings', { params: { limit: 12 } })
      .then(({ data }) => setListings((data.listings || []).filter((l) => l.quantity_available > 0).slice(0, 4)))
      .catch(() => setListings([]));
  }, []);

  if (listings?.length === 0) return null;

  return (
    <section className="py-20 sm:py-28 bg-white">
      <div className={SECTION}>
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <h2 className={HEADING}>In the marketplace now</h2>
          <Link to="/marketplace" className="py-2 font-semibold underline underline-offset-4 decoration-2 decoration-primary-500 hover:text-primary-700">
            See all products
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-8">
          {listings
            ? listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)
            : [...Array(4)].map((_, i) => <div key={i} className="skeleton aspect-[4/5] rounded-2xl" />)}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// FEATURES SECTION
// ============================================================

const FEATURES = [
  {
    icon: MapPin,
    title: 'Find establishments',
    description: 'See waste facilities, recycling centers and junk shops near you on a map.',
  },
  {
    icon: Recycle,
    title: 'Trade materials',
    description: 'Buy and sell recyclable materials instead of throwing them away.',
  },
  {
    icon: ShoppingBag,
    title: 'Shop local',
    description: 'Upcycled and reusable goods from verified businesses.',
  },
  {
    icon: Leaf,
    title: 'Track drop-offs',
    description: 'Schedule a drop-off, follow its status and keep a record of what you recycled.',
  },
  {
    icon: Users,
    title: 'Ask the community',
    description: 'Share tips and questions with other residents in the forum.',
  },
  {
    icon: Shield,
    title: 'Know who you deal with',
    description: 'Moderators review every business. Pay with cash on pickup, or online in test mode.',
  },
];

function FeaturesSection() {
  return (
    <section id="features" className="py-20 sm:py-28 bg-gray-50">
      <div className={`${SECTION} grid lg:grid-cols-[5fr_7fr] gap-10 lg:gap-16`}>
        <div className="lg:sticky lg:top-32 lg:self-start">
          <h2 className={HEADING}>One place for things worth keeping</h2>
          <p className="mt-5 text-lg text-gray-600 max-w-md">
            Waste management, recycling and local shopping for Metro Cebu.
          </p>
        </div>
        <ul>
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <li key={title} className="flex gap-5 sm:gap-7 py-6 sm:py-7 border-b border-gray-200 first:pt-0 last:border-0">
              <Icon className="w-7 h-7 mt-0.5 shrink-0 text-primary-600" />
              <div>
                <h3 className="text-2xl font-semibold">{title}</h3>
                <p className="mt-1.5 text-gray-600 text-lg leading-relaxed">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ============================================================
// HOW IT WORKS
// ============================================================

const STEPS = [
  { icon: MapPin, title: 'Find a place', description: 'Search for establishments that take your materials. Filter by type, location and rating.' },
  { icon: Recycle, title: 'Drop off or shop', description: 'Schedule a drop-off, or buy and sell through the marketplace.' },
  { icon: Leaf, title: 'See it add up', description: 'Follow each drop-off and share what you learn in the forum.' },
];

function HowItWorksSection() {
  return (
    <section id="how-it-works" className="py-20 sm:py-28 bg-white">
      <div className={SECTION}>
        <h2 className={`${HEADING} max-w-3xl`}>Three steps from clutter to reuse</h2>

        {/* The green line fills from step to step as you scroll */}
        <ol className="scroll-steps relative mt-14 grid md:grid-cols-3 gap-12 md:gap-8">
          <li aria-hidden="true" className="absolute left-7 -translate-x-1/2 top-0 bottom-28 w-1 rounded-full bg-primary-100 md:hidden">
            <span className="step-fill block w-full h-full rounded-full bg-primary-500 origin-top [--from-y:0]" />
          </li>
          <li aria-hidden="true" className="absolute left-0 right-[calc(33.33%-2rem)] top-7 -translate-y-1/2 h-1 rounded-full bg-primary-100 hidden md:block">
            <span className="step-fill block w-full h-full rounded-full bg-primary-500 origin-left [--from-x:0]" />
          </li>
          {STEPS.map(({ icon: Icon, title, description }) => (
            <li key={title} className="relative flex md:block gap-6">
              <span className="w-14 h-14 shrink-0 rounded-full bg-primary-500 text-primary-950 ring-8 ring-white flex items-center justify-center">
                <Icon className="w-6 h-6" />
              </span>
              <div className="md:mt-7">
                <h3 className="text-2xl sm:text-3xl font-semibold">{title}</h3>
                <p className="mt-2 text-lg text-gray-600 leading-relaxed max-w-sm">{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ============================================================
// WHO IT'S FOR
// ============================================================

const AUDIENCES = [
  {
    title: 'For residents',
    panel: 'bg-primary-100',
    points: ['Find drop-off points near you', 'Shop recycled and reusable goods', 'Schedule and track your drop-offs', 'Join the community forum'],
    action: 'Create a free account',
  },
  {
    title: 'For businesses',
    panel: 'bg-white ring-1 ring-inset ring-gray-200',
    points: ['Create your establishment profile', 'List products in your own shop', 'Manage orders and drop-offs', 'See your reviews and analytics'],
    action: 'Join as a business',
  },
];

function AudienceSection() {
  return (
    <section className="py-20 sm:py-28 bg-gray-50">
      <div className={SECTION}>
        <h2 className={HEADING}>Made for homes and shops</h2>
        <div className="mt-12 grid md:grid-cols-2 gap-5">
          {AUDIENCES.map(({ title, panel, points, action }) => (
            <div key={title} className={`flex flex-col p-7 sm:p-11 rounded-[2rem] ${panel}`}>
              <h3 className="text-3xl sm:text-4xl font-semibold">{title}</h3>
              <ul className="mt-7 mb-10 space-y-3.5 text-lg flex-1">
                {points.map((point) => (
                  <li key={point} className="flex gap-3">
                    <Check className="w-5 h-5 mt-1 shrink-0 text-primary-700" strokeWidth={3} />
                    {point}
                  </li>
                ))}
              </ul>
              <Link to="/register" className={`${BUTTON_DARK} self-start`}>{action}</Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// CTA SECTION
// ============================================================

function CTASection() {
  return (
    // The map lines draw themselves as the section scrolls into view
    <section className="scroll-draw relative overflow-hidden bg-primary-500 text-primary-950">
      <ContourArt className="absolute -right-72 -bottom-96 sm:-right-40 sm:-bottom-32 w-[820px] h-[820px] opacity-60 pointer-events-none" />
      <div className={`${SECTION} relative py-28 sm:py-40`}>
        <h2 className="text-5xl sm:text-7xl font-semibold leading-[0.98] tracking-[-0.03em] max-w-3xl">
          Start with one thing you don't need
        </h2>
        <div className="mt-10 flex flex-col sm:flex-row gap-3">
          <Link to="/register" className={BUTTON_DARK}>Create a free account</Link>
          <Link to="/establishments" className={BUTTON_LINE}>Find a drop-off point</Link>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// MAIN LANDING PAGE
// ============================================================

export default function Landing() {
  return (
    <main>
      <HeroSection />
      <MarketplaceSection />
      <FeaturesSection />
      <HowItWorksSection />
      <AudienceSection />
      <CTASection />
    </main>
  );
}

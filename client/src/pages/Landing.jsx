import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import ListingCard from '../components/marketplace/ListingCard';

const SECTION = 'max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8';
const HEADING = 'text-[2.75rem] sm:text-6xl lg:text-7xl font-semibold leading-[0.98] tracking-[-0.035em]';
const BUTTON_DARK = 'inline-flex items-center justify-center min-h-[52px] px-7 rounded-full font-semibold bg-pop text-onpop hover:bg-pop-hover transition-colors active:scale-[0.98]';

// ============================================================
// OPENING: what GreenPlace does, and a box of things to recycle
// ============================================================

function Hero() {
  return (
    // Pulled up under the floating navbar so the green reaches the top of the screen
    <section className="relative -mt-[88px] pt-[88px] bg-brand text-onbrand overflow-clip pb-16 sm:pb-24 lg:pb-0">
      <div className={`${SECTION} relative z-10 pt-8 sm:pt-16 lg:pt-[6vh] lg:pb-[max(7rem,18vh)] lg:min-h-[min(50rem,calc(100vh-88px))] flex flex-col justify-center`}>
        <h1 className="text-[13.5vw] sm:text-[6rem] lg:text-[min(7.8vw,8rem)] font-semibold leading-[0.9] tracking-[-0.045em]">
          Drop off waste.
          <br />
          Shop recycled.
        </h1>
        <p className="mt-5 sm:mt-7 text-lg sm:text-xl max-w-md leading-snug text-pretty">
          Find who takes your recyclables in Metro Cebu, and buy recycled and reusable goods from local shops.
        </p>
        <div className="mt-6 sm:mt-8 flex flex-wrap gap-3">
          <Link to="/establishments" className={BUTTON_DARK}>Find a drop-off point</Link>
          <Link to="/marketplace" className="inline-flex items-center justify-center min-h-[52px] px-7 rounded-full font-semibold bg-white text-onbrand hover:bg-primary-100 transition-colors active:scale-[0.98]">Shop recycled goods</Link>
        </div>
      </div>
      {/* Made for GreenPlace in Blender. It sinks behind the page below as you scroll. */}
      <img
        src="/images/recyclables.webp"
        alt="A cardboard box full of bottles and cans, next to a bundle of old newspapers"
        width="1720"
        height="892"
        fetchPriority="high"
        className="hero-object relative block mx-auto w-[98%] sm:w-[86%] mt-9 lg:m-0 lg:absolute lg:right-[2.5vw] lg:bottom-[4.75rem] lg:w-[min(54vw,50rem,88vh)]"
      />
    </section>
  );
}

// ============================================================
// PRODUCTS
// ============================================================

const pixels = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img.naturalWidth * img.naturalHeight);
  img.onerror = () => resolve(0);
  img.src = src || '';
  setTimeout(() => resolve(0), 2500);
});

// The biggest spot goes to a featured product, or else to the sharpest photo.
async function arrangeShelf(listings) {
  const inStock = listings.filter((l) => l.quantity_available > 0).slice(0, 5);
  const sizes = await Promise.all(inStock.map((l) => (l.is_featured ? Infinity : pixels(l.primary_image))));
  const lead = inStock[sizes.indexOf(Math.max(...sizes))];
  return lead ? [lead, ...inStock.filter((l) => l !== lead)] : [];
}

function Products() {
  const [listings, setListings] = useState(null);

  useEffect(() => {
    api.get('/marketplace/listings', { params: { limit: 12 } })
      .then(({ data }) => arrangeShelf(data.listings || []))
      .then(setListings)
      .catch(() => setListings([]));
  }, []);

  if (listings?.length === 0) return null;

  return (
    <section className="py-20 sm:py-28">
      <div className={SECTION}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 mb-8 sm:mb-12">
          <h2 className={HEADING}>In the shops now</h2>
          <Link to="/marketplace" className={BUTTON_DARK}>Shop all products</Link>
        </div>
        <div className="shelf grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-8 sm:gap-y-10">
          {(listings || [...Array(5)]).map((listing, i) => {
            const lead = i === 0;
            const tile = lead ? 'col-span-2 lg:row-span-2 [&>a]:grow [&>a]:grid lg:[&_[data-card-photo]]:relative lg:[&_img]:absolute lg:[&_img]:inset-0' : '';
            const photo = lead ? 'aspect-square lg:aspect-auto' : 'aspect-square';
            return listing ? (
              <ListingCard key={listing.id} listing={listing} photo={photo} className={tile} />
            ) : (
              <div key={i} className={tile}><div className={`${photo} rounded-2xl skeleton ${lead ? 'lg:h-full' : ''}`} /></div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// DROP-OFF FINDER: pick a material, see who takes it
// ============================================================

function DropOffSection() {
  const [materials, setMaterials] = useState([]);
  const [chosen, setChosen] = useState('');
  const [places, setPlaces] = useState(null);

  useEffect(() => {
    api.get('/businesses/public/materials')
      .then(({ data }) => {
        setMaterials(data.materials || []);
        setChosen(data.materials?.[0] || '');
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!chosen) return;
    let stale = false;
    api.get('/businesses/public', { params: { material: chosen, acceptsDropOffs: 'true', limit: 4 } })
      .then(({ data }) => !stale && setPlaces({ material: chosen, list: data.businesses || [] }))
      .catch(() => !stale && setPlaces(null));
    return () => { stale = true; };
  }, [chosen]);

  return (
    <section id="drop-off" className="relative z-10 scroll-mt-20 bg-primary-900 text-primary-100 rounded-[2rem] sm:rounded-[3rem] mx-2 sm:mx-3 -mt-8 sm:-mt-12 py-16 sm:py-24">
      <div className={`${SECTION} grid lg:grid-cols-[7fr_5fr] gap-x-20 gap-y-12`}>
        <div>
          <h2 className={`${HEADING} text-white`}>What do you need to recycle?</h2>
          <div className="mt-8 sm:mt-10 flex flex-wrap gap-2 sm:gap-2.5">
            {materials.map((material) => (
              <button
                key={material}
                onClick={() => setChosen(material)}
                aria-pressed={chosen === material}
                className={`min-h-[48px] sm:min-h-[60px] px-5 sm:px-7 rounded-full font-display text-lg sm:text-2xl font-semibold tracking-tight transition-colors duration-300 ${
                  chosen === material ? 'bg-brand text-onbrand' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {material}
              </button>
            ))}
          </div>
        </div>
        <div className="lg:min-h-[26rem] flex flex-col">
          <p role="status" className="text-lg">
            {places && (places.list.length ? `These places take ${places.material}` : `No drop-off point takes ${places.material} right now`)}
          </p>
          <ul key={places?.material} className="stagger-in mt-3">
            {places?.list.map((place) => (
              <li key={place.id} className="border-b border-white/20">
                <Link to={`/establishments/${place.slug}`} className="group block py-4 sm:py-5">
                  <span className="block font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white group-hover:text-brand transition-colors">
                    {place.name}
                  </span>
                  <span className="block mt-0.5">{[place.category, place.city].filter(Boolean).join(', ')}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            to={chosen ? `/establishments?material=${encodeURIComponent(chosen)}` : '/establishments'}
            className="mt-7 self-start inline-flex items-center justify-center min-h-[52px] px-7 rounded-full font-semibold bg-brand text-onbrand hover:bg-primary-200 transition-colors active:scale-[0.98]"
          >
            See them on the map
          </Link>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// HOW PICKUP WORKS
// ============================================================

const STEPS = [
  { title: 'Choose', description: 'Add what you like to your cart and set a pickup day.' },
  { title: 'Collect', description: 'The shop confirms your order and tells you when it is ready.' },
  { title: 'Pay', description: 'Pay cash when you pick it up, or online with GCash or Maya.' },
];

function PickupSection() {
  return (
    <section id="how-it-works" className="pt-4 sm:pt-8 pb-20 sm:pb-32">
      <div className={`${SECTION} grid lg:grid-cols-[4fr_8fr] gap-x-16 gap-y-12`}>
        <h2 className={HEADING}>How pickup works</h2>

        {/* The green line fills from step to step as you scroll */}
        <ol className="scroll-steps relative">
          <li aria-hidden="true" className="absolute left-0 inset-y-0 w-1.5 rounded-full bg-primary-100">
            <span className="step-fill block w-full h-full rounded-full bg-primary-500 origin-top [--from-y:0]" />
          </li>
          {STEPS.map(({ title, description }) => (
            <li key={title} className="pl-8 sm:pl-14 py-5 sm:py-8 grid sm:grid-cols-2 sm:items-end gap-x-10 gap-y-1.5">
              <h3 className="text-5xl sm:text-7xl lg:text-8xl font-semibold leading-none tracking-[-0.045em]">{title}</h3>
              <p className="text-lg sm:text-xl text-gray-600 max-w-sm sm:pb-1.5 text-pretty">{description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ============================================================
// SELLERS
// ============================================================

function SellerSection() {
  return (
    // Opens from a rounded frame to the full width of the screen as you scroll
    <section className="scroll-open relative bg-brand text-onbrand overflow-clip pb-14 lg:pb-0">
      <div className="max-w-[84rem] mx-auto px-9 sm:px-16 lg:px-20 pt-16 sm:pt-24 lg:py-40 lg:min-h-[46rem] flex flex-col justify-center">
        <div className="relative z-10 max-w-2xl">
          <h2 className={HEADING}>Sell what you make or mend</h2>
          <p className="mt-5 sm:mt-6 text-lg sm:text-xl max-w-md leading-snug text-pretty">
            List your products, manage orders and accept drop-offs in one place. We review every shop before it opens.
          </p>
          <Link to="/register" className={`mt-7 sm:mt-8 ${BUTTON_DARK}`}>Open a shop</Link>
        </div>
      </div>
      {/* Made for GreenPlace in Blender */}
      <img
        src="/images/can-planters.webp"
        alt="Plants growing in old food cans"
        width="1311"
        height="934"
        loading="lazy"
        className="block mx-auto w-[84%] mt-10 lg:m-0 lg:absolute lg:right-[4vw] lg:bottom-[7%] lg:w-[min(46vw,50rem)]"
      />
    </section>
  );
}

export default function Landing() {
  return (
    <main>
      <Hero />
      <DropOffSection />
      <Products />
      <PickupSection />
      <SellerSection />
    </main>
  );
}

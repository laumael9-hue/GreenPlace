import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import ListingCard from '../components/marketplace/ListingCard';

const SECTION = 'max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8';
const HEADING = 'text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.02]';
const BUTTON_DARK = 'inline-flex items-center justify-center min-h-[52px] px-7 rounded-full font-semibold bg-primary-950 text-white hover:bg-primary-900 transition-colors active:scale-[0.98]';

// ============================================================
// THE SHELF: headline and products together on bright green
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
  const inStock = listings.filter((l) => l.quantity_available > 0).slice(0, 7);
  const sizes = await Promise.all(inStock.map((l) => (l.is_featured ? Infinity : pixels(l.primary_image))));
  const lead = inStock[sizes.indexOf(Math.max(...sizes))];
  return lead ? [lead, ...inStock.filter((l) => l !== lead)] : [];
}

const PHONE_TILE = 'w-[62vw] sm:w-[38vw] shrink-0 snap-start lg:w-auto';
const SPOTS = [
  { tile: 'lg:col-start-8 lg:col-span-5 lg:row-start-1 lg:row-span-2', photo: 'aspect-[4/5] lg:aspect-auto lg:h-[min(50rem,56vw)]' },
  { tile: 'lg:col-span-4', photo: 'aspect-[4/5] lg:aspect-auto lg:h-[min(22rem,25vw)]' },
  { tile: 'lg:col-span-3', photo: 'aspect-[4/5] lg:aspect-auto lg:h-[min(22rem,25vw)]' },
];
const SMALL_SPOT = { tile: 'lg:col-span-3', photo: 'aspect-[4/5]' };

function Shelf() {
  const [listings, setListings] = useState(null);

  useEffect(() => {
    api.get('/marketplace/listings', { params: { limit: 12 } })
      .then(({ data }) => arrangeShelf(data.listings || []))
      .then(setListings)
      .catch(() => setListings([]));
  }, []);

  return (
    // Pulled up under the floating navbar so the green reaches the top of the screen
    <section className="-mt-[88px] pt-[88px] bg-primary-500 text-primary-950 overflow-x-clip">
      <div className={`${SECTION} pt-6 sm:pt-12 pb-14 sm:pb-20 lg:grid lg:grid-cols-12 lg:gap-x-5 lg:gap-y-12`}>
        <div className="lg:col-span-7">
          <h1 className="text-[11.4vw] sm:text-7xl lg:text-[min(6.3vw,6rem)] font-semibold leading-[0.96] tracking-[-0.035em]">
            Shop recycled.
            <br />
            Drop off the rest.
          </h1>
          <p className="mt-4 sm:mt-6 sm:text-xl max-w-lg leading-relaxed">
            Recycled and reusable goods from shops in Metro Cebu. Order here, then pick up and pay at the shop.
          </p>
          <div className="mt-5 sm:mt-8 flex flex-wrap items-center gap-x-7 gap-y-3">
            <Link to="/marketplace" className={BUTTON_DARK}>Shop all products</Link>
            <a href="#drop-off" className="hidden sm:inline py-3 font-semibold underline underline-offset-4 decoration-2 hover:decoration-white">
              Find a drop-off point
            </a>
          </div>
        </div>

        {/* A swipeable row on phones; on laptops the tiles join the grid around the headline */}
        {listings?.length !== 0 && (
          <div className="shelf mt-8 -mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6 flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-proximity [scrollbar-width:none] lg:contents">
            {(listings || [...Array(7)]).map((listing, i) => {
              const { tile, photo } = SPOTS[i] || SMALL_SPOT;
              return listing ? (
                <ListingCard key={listing.id} listing={listing} onGreen photo={photo} className={`${PHONE_TILE} ${tile}`} />
              ) : (
                <div key={i} className={`${PHONE_TILE} ${tile}`}><div className={`${photo} rounded-2xl bg-primary-400`} /></div>
              );
            })}
          </div>
        )}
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
  { title: 'Pay', description: 'Pay cash at the shop when you pick it up.' },
];

function PickupSection() {
  return (
    <section id="how-it-works" className="py-20 sm:py-28 bg-white">
      <div className={`${SECTION} grid lg:grid-cols-[4fr_8fr] gap-12 lg:gap-16`}>
        <h2 className={HEADING}>How pickup works</h2>

        {/* The green line fills from step to step as you scroll */}
        <ol className="scroll-steps relative grid md:grid-cols-3 gap-10 md:gap-8 lg:pt-3">
          <li aria-hidden="true" className="absolute left-[7px] top-3 bottom-16 w-1 rounded-full bg-primary-100 md:hidden">
            <span className="step-fill block w-full h-full rounded-full bg-primary-500 origin-top [--from-y:0]" />
          </li>
          <li aria-hidden="true" className="absolute inset-x-0 top-0 lg:top-3 h-1 rounded-full bg-primary-100 hidden md:block">
            <span className="step-fill block w-full h-full rounded-full bg-primary-500 origin-left [--from-x:0]" />
          </li>
          {STEPS.map(({ title, description }) => (
            <li key={title} className="relative pl-10 md:pl-0 md:pt-9">
              <span aria-hidden="true" className="absolute left-0 top-2 md:-top-[7px] w-[18px] h-[18px] rounded-full bg-primary-500 ring-4 ring-white" />
              <h3 className="text-2xl sm:text-3xl font-semibold">{title}</h3>
              <p className="mt-2 text-lg text-gray-600 leading-relaxed max-w-xs">{description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ============================================================
// DROP-OFF FINDER
// ============================================================

function DropOffSection() {
  const [materials, setMaterials] = useState([]);
  const [places, setPlaces] = useState([]);

  useEffect(() => {
    api.get('/businesses/public/materials').then(({ data }) => setMaterials(data.materials || [])).catch(() => {});
    api.get('/businesses/public', { params: { acceptsDropOffs: 'true', limit: 5 } })
      .then(({ data }) => setPlaces(data.businesses || []))
      .catch(() => {});
  }, []);

  return (
    <section id="drop-off" className="scroll-mt-20 py-20 sm:py-28 bg-gray-50">
      <div className={`${SECTION} grid lg:grid-cols-2 gap-14 lg:gap-20`}>
        <div>
          <h2 className={HEADING}>What do you need to recycle?</h2>
          {materials.length > 0 && (
            <>
              <p className="mt-5 text-lg text-gray-600">Choose a material to see who takes it.</p>
              <div className="mt-7 flex flex-wrap gap-2.5">
                {materials.map((material) => (
                  <Link
                    key={material}
                    to={`/establishments?material=${encodeURIComponent(material)}`}
                    className="inline-flex items-center min-h-[48px] px-5 rounded-full bg-primary-100 text-primary-950 text-lg font-medium hover:bg-primary-500 transition-colors duration-300"
                  >
                    {material}
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
        <div>
          <ul className="border-t border-gray-300">
            {places.map((place) => (
              <li key={place.id} className="border-b border-gray-300">
                <Link to={`/establishments/${place.slug}`} className="group flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-5">
                  <span className="font-display text-xl sm:text-2xl font-semibold tracking-tight group-hover:underline underline-offset-4 decoration-2 decoration-primary-500">
                    {place.name}
                  </span>
                  <span className="text-gray-600">{[place.category, place.city].filter(Boolean).join(', ')}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/establishments" className="mt-6 inline-block py-2 font-semibold underline underline-offset-4 decoration-2 decoration-primary-500 hover:text-primary-700">
            See every place on the map
          </Link>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// SELLERS
// ============================================================

function SellerSection() {
  return (
    <section className="bg-gray-50">
      {/* Opens from a rounded frame to the full width of the screen as you scroll */}
      <div className="scroll-open relative min-h-[34rem] h-[88vh] max-h-[56rem] flex items-end text-white">
        <img
          src="/images/hero-cebu-green.jpg"
          alt="Green coconut palms and hills overlooking the sea in Cebu"
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover object-[center_62%]"
        />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-primary-950/90 to-transparent" />
        <div className="relative w-full max-w-[84rem] mx-auto px-9 sm:px-16 pb-14 sm:pb-20 flex flex-col lg:flex-row lg:items-end justify-between gap-7">
          <div>
            <h2 className={HEADING}>Sell what you make or mend</h2>
            <p className="mt-4 text-lg max-w-xl">
              List your products, manage orders and accept drop-offs in one place. We review every shop before it opens.
            </p>
          </div>
          <Link to="/register" className="shrink-0 self-start lg:self-auto inline-flex items-center justify-center min-h-[52px] px-7 rounded-full font-semibold bg-primary-500 text-primary-950 hover:bg-primary-400 transition-colors active:scale-[0.98]">
            Open a shop
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <main>
      <Shelf />
      <PickupSection />
      <DropOffSection />
      <SellerSection />
    </main>
  );
}

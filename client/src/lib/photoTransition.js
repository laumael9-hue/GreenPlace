export const loadProductPage = () => import('../pages/ProductDetail');

// Opens a product page by growing the card's photo into the page's photo. Leaves the
// click alone (a normal link) for new-tab clicks, older browsers and reduced motion.
export async function openWithPhoto(event, navigate, to, photo) {
  if (
    !document.startViewTransition || !photo || event.button !== 0
    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) return;
  event.preventDefault();

  const frame = event.currentTarget.closest('[data-card]').querySelector('[data-card-photo]');
  await loadProductPage().catch(() => {});
  frame.style.viewTransitionName = 'product-photo';

  const transition = document.startViewTransition(async () => {
    frame.style.viewTransitionName = '';
    navigate(to, { state: { photo } });
    // Wait for the new page, but never long enough to be noticed.
    for (let i = 0; i < 40 && !document.querySelector('[data-product-photo]'); i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  });
  transition.ready.catch(() => {});
}

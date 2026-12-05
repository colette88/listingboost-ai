export function offer() {
  const cents = Number(process.env.LISTINGBOOST_PRICE_CENTS ?? 1999);
  const display = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
    (Number.isSafeInteger(cents) && cents > 0 && cents < 1000000 ? cents : 1999) / 100,
  );
  let checkout = '';
  try {
    const url = new URL(process.env.WHOP_CHECKOUT_URL ?? '');
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      ['whop.com', 'www.whop.com', 'sandbox.whop.com', 'checkout.whop.com'].includes(url.hostname)
    )
      checkout = url.href;
  } catch {
    /* Checkout is offered when a valid Whop link is configured. */
  }
  const configured = Number(process.env.AI_INCLUDED_CREDITS ?? 20);
  return {
    display,
    checkout,
    credits: Number.isInteger(configured) && configured >= 0 && configured <= 100 ? configured : 20,
  };
}

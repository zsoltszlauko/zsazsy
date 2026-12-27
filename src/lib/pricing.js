// Zsazsy's prices for salons, in one place. Shown in the app, used by the admin page.
export const FREE_MONTHS = 3;
// Automatic payments (Stripe) are off for now: salons pay by Zelle. Turn on once Stripe is set up.
export const AUTO_PAY = false;
export const FOUNDING_SPOTS = 13;
export const PRICES = {
  founding: { monthly: 19, yearly: 190 }, // yearly = 10 months, two months free
  regular: { monthly: 25, yearly: 250 },
};
export const planLabel = (tier, billing) =>
  billing === 'yearly' ? `$${PRICES[tier].yearly}/year + tax` : `$${PRICES[tier].monthly}/month + tax`;

/* BLACK & RICH — site content and rules.
   Everything the site shows about products, prices, points and the team lives here.
   Products and prices come from the latest menu image. */
window.BR_CONFIG = {
  brand: 'BLACK & RICH',
  tagline: 'Play. Eat. Chill. Repeat.',
  currency: 'SAR',

  /* Points rules (editable): 1 point per 1 SAR paid; 10 points = 1 SAR off. */
  points: { earnPerSar: 1, redeemPointsPerSar: 10 },

  /* Order safety limits (the database enforces the same numbers). */
  limits: { maxPerItem: 10, maxItems: 20, maxTotal: 300 },

  /* The four coin types. Every order earns Onyx Coins (1 per SAR paid). Lucky drops add the rarer coins.
     Spending always counts in points: 10 points = 1 SAR off. */
  coins: {
    onyx:     { name: 'Onyx Coin',     plural: 'Onyx Coins',     value: 1 },
    amethyst: { name: 'Amethyst Coin', plural: 'Amethyst Coins', value: 3 },
    royal:    { name: 'Royal Coin',    plural: 'Royal Coins',    value: 15 },
    crown:    { name: 'Crown Coin',    plural: 'Crown Coins',    value: 30 }
  },

  /* Lucky drops (shown on the Rewards page). The real draw happens on the server when an order is marked
     Done, once per order. If you change these numbers, the database function set_order_status must change too. */
  drops: [
    { chance: '1%',    prize: '1 Amethyst Coin',  note: '3 points' },
    { chance: '0.1%',  prize: '1 Crown Coin',     note: 'Super drop, 30 points' },
    { chance: '0.01%', prize: '1 Royal Coin',     note: '15 points' },
    { chance: '0.01%', prize: '30 Onyx Coins',    note: '30 points' }
  ],

  /* Levels are based on lifetime points earned (editable). */
  levels: [
    { name: 'Member', min: 0 },
    { name: 'Silver', min: 100 },
    { name: 'Gold', min: 300 }
  ],

  categories: [
    { id: 'gaming',   name: 'Gaming',    img: 'assets/ps5.jpg',      alt: 'PlayStation 5 console with controller' },
    { id: 'lughoza',  name: 'Lughoza',   img: 'assets/lughoza.jpg',  alt: 'Ridged chips served with three dips' },
    { id: 'cocktail', name: 'Cocktail',  img: 'assets/cocktail.jpg', alt: 'Iced cocktail with mint and lime' },
    { id: 'icecream', name: 'Ice Cream', img: 'assets/icecream.jpg', alt: 'Bowl of ice cream' }
  ],

  /* Numbers (no) match the numbers printed on the menu. */
  products: [
    { id: 1, no: 1, cat: 'gaming',   name: '15 Minutes on PS5',                 price: 15 },
    { id: 2, no: 2, cat: 'gaming',   name: '20 Minutes + 5 Minutes FREE on PS5', price: 20 },
    { id: 3, no: 3, cat: 'lughoza',  name: 'Normal Lughoza',                    price: 6 },
    { id: 4, no: 4, cat: 'lughoza',  name: 'Vegetable Lughoza',                 price: 6 },
    { id: 5, no: 5, cat: 'lughoza',  name: 'Spicy Lughoza',                     price: 6 },
    { id: 6, no: 6, cat: 'cocktail', name: 'Cocktail',                          price: 6 },
    { id: 7, no: 7, cat: 'icecream', name: 'Ice Cream',                         price: 2 }
  ],

  /* Shared online database (Supabase). The key below is the public browser key; it is safe to publish
     because the database only allows what the security rules permit. Leave both empty for local-only mode. */
  supabase: { url: 'https://sjhtthhadmiuwiowbnui.supabase.co', key: 'sb_publishable_5FNsFpjetfzXTYNhp5yDgg_FfUQj5Cs' },
  football: ['FIFA World Cup', 'Roshn League'],

  team: [
    { name: 'Baraa', role: 'Admin' },
    { name: 'Fahad' },
    { name: 'Elias' },
    { name: 'Nawaf' }
  ]
};

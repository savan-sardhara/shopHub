const manifestCategoryToStoreCategory = {
  smartphones: 'electronics',
  laptops: 'electronics',
  tablets: 'electronics',
  'mobile-accessories': 'mobile-audio',
  furniture: 'home-living',
  'home-decoration': 'home-living',
  'kitchen-accessories': 'kitchen-grocery',
  groceries: 'kitchen-grocery',
  beauty: 'beauty-fragrance',
  'skin-care': 'beauty-fragrance',
  fragrances: 'beauty-fragrance',
  'mens-shirts': 'fashion-accessories',
  tops: 'fashion-accessories',
  'womens-dresses': 'fashion-accessories',
  'womens-bags': 'fashion-accessories',
  'womens-jewellery': 'fashion-accessories',
  sunglasses: 'fashion-accessories',
  'mens-watches': 'fashion-accessories',
  'womens-watches': 'fashion-accessories',
  'mens-shoes': 'footwear',
  'womens-shoes': 'footwear',
  'sports-accessories': 'sports-auto',
  motorcycle: 'sports-auto',
  vehicle: 'sports-auto',
};

const heldBack = {
  smartphones: [121, 122, 129, 134, 136],
  'sports-accessories': [137, 143, 144, 146, 152],
  'mobile-accessories': [99, 102, 105, 109, 110],
  'kitchen-accessories': [48, 51, 58, 64, 77],
  groceries: [16, 20, 23, 27, 38],
};

const statusOverrides = {
  3: 'draft',
  14: 'archived',
  43: 'archived',
  47: 'draft',
  68: 'draft',
  78: 'archived',
  86: 'draft',
  108: 'draft',
  155: 'draft',
  178: 'archived',
  189: 'archived',
};

const stockOverrides = {
  9: 4,
  15: 3,
  26: 2,
  86: 3,
  117: 0,
  132: 0,
  136: 2,
  153: 0,
  192: 3,
  193: 0,
};

const titleOverrides = {
  7: 'Chanel Coco Noir Eau de Parfum',
  9: 'Dolce & Gabbana Dolce Shine Eau de Parfum',
  10: 'Gucci Bloom Eau de Parfum',
  59: 'Everyday Drinking Glass',
  68: 'Non-Stick Frying Pan',
  69: 'Ceramic Dinner Plate',
  74: 'Stainless Steel Spoon',
  75: 'Serving Tray',
  82: 'Dell XPS 13 9300 Laptop',
  83: 'Blue & Black Check Shirt',
  84: 'Gigabyte Aorus Graphic Tee',
  85: 'Classic Plaid Shirt',
  86: 'Short Sleeve Casual Shirt',
  87: "Men's Checked Shirt",
  91: 'Off-White & Red Sports Sneakers',
  92: 'Off-White & Red Trainer Sneakers',
  113: 'ShopHub Urban 400 Motorcycle',
  115: 'MotoGP CI.H1 Track Edition',
  121: 'Apple iPhone 5s (Certified Refurbished)',
  122: 'Apple iPhone 6 (Certified Refurbished)',
  124: 'Apple iPhone X',
  127: 'Oppo K1',
  131: 'Samsung Galaxy S7',
  132: 'Samsung Galaxy S8',
  133: 'Samsung Galaxy S10',
  135: 'Vivo V9',
  136: 'Vivo X21',
  149: 'Golf Iron Set',
  158: 'Classic Wayfarer Sunglasses',
  161: 'Samsung Galaxy Tab A8',
  163: "Girls' Summer Dress",
  167: 'Chrysler 300 Touring',
  168: 'Dodge Charger SXT RWD',
  170: 'Dodge Durango SXT RWD',
  171: 'Chrysler Pacifica Touring',
  180: 'Dress Pea Cocktail Dress',
  188: 'Pampi Everyday Shoes',
  193: "Gold-Tone Women's Watch",
  194: "Women's Classic Wrist Watch",
};

const brandOverrides = {
  113: 'ShopHub Motors',
  115: 'MotoGP',
  167: 'Chrysler',
  168: 'Dodge',
  170: 'Dodge',
  171: 'Chrysler',
};

const featuredProductIds = [
  123, 82, 12, 66, 8, 174, 88, 168, 100, 96, 147, 36, 11, 164, 190, 133,
];

const popularProductIds = [123, 100, 66, 8, 174, 88, 12, 36, 147, 164, 96, 133];

const categoryCopy = {
  electronics: {
    extra:
      'Each device is checked for power-on, display and battery health before dispatch and ships with a GST invoice and seller-backed warranty.',
    attributes: {
      warranty: '6–12 months seller warranty',
      condition: 'New or certified refurbished as listed',
      box_contents: 'Device, compatible charger and documents',
    },
  },
  'mobile-audio': {
    extra:
      'Packed with the right cables and a quick-start note, so it works with the phone or laptop you already own.',
    attributes: {
      warranty: '6 months seller warranty',
      compatibility: 'iOS and Android',
      care: 'Wipe with a dry microfibre cloth',
    },
  },
  'home-living': {
    extra:
      'Photographed in daylight and packed by the seller. Natural materials may show small variations in grain, weave or glaze.',
    attributes: {
      care: 'Dust with a soft cloth; avoid harsh cleaners',
      origin: 'Dispatched from India',
      assembly: 'Minimal assembly where required',
    },
  },
  'kitchen-grocery': {
    extra:
      'Quality-checked before packing. Pantry items carry a printed best-before date; tools are selected for daily kitchen use.',
    attributes: {
      storage: 'Store in a cool, dry place',
      care: 'Wipe clean after use; follow the product instructions',
      origin: 'India',
    },
  },
  'beauty-fragrance': {
    extra:
      'Sealed and checked before dispatch. Patch-test new skincare and keep fragrance away from direct sunlight.',
    attributes: {
      skin_type: 'Suitable for most skin types',
      shelf_life: '24 months from packing',
      storage: 'Keep cool and away from direct sunlight',
    },
  },
  'fashion-accessories': {
    extra:
      'Measured and photographed by the seller. Check the size and care notes before ordering; accessories arrive in protective packaging.',
    attributes: {
      fit: 'See size guidance in the description',
      care: 'Gentle hand wash or dry clean as appropriate',
      origin: 'Dispatched from India',
    },
  },
  footwear: {
    extra:
      'Try the pair indoors first. Sizes follow the brand chart; if you are between sizes, message the seller before ordering.',
    attributes: {
      fit: 'True to size unless noted',
      care: 'Clean with a soft brush; air dry away from direct heat',
      origin: 'Dispatched from India',
    },
  },
  'sports-auto': {
    extra:
      'Checked before dispatch. Vehicles are listed with inspection notes and paperwork guidance; sports gear is selected for regular use.',
    attributes: {
      usage: 'Everyday training and weekend use',
      care: 'Clean and store dry after use',
      origin: 'India',
    },
  },
};

module.exports = {
  manifestCategoryToStoreCategory,
  heldBack,
  statusOverrides,
  stockOverrides,
  titleOverrides,
  brandOverrides,
  featuredProductIds,
  popularProductIds,
  categoryCopy,
};

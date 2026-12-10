const { getPublicUrl } = require("../../infra/storage");

const attributeLabels = {
  material: "Material",
  colour: "Colour",
  color: "Colour",
  finish: "Finish",
  dimensions: "Dimensions",
  capacity: "Capacity",
  weight: "Weight",
  care: "Care",
  origin: "Origin",
  craft: "Craft",
  collection: "Collection",
  pieces: "Pieces",
  burn_time: "Burn time",
};

const attributeOrder = [
  "material",
  "dimensions",
  "capacity",
  "weight",
  "pieces",
  "finish",
  "colour",
  "color",
  "wax",
  "volume",
  "scent",
  "burn_time",
  "care",
  "origin",
  "craft",
  "collection",
  "shelf_life",
];

const humanize = (value) =>
  String(value)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const toAttributes = (attributes) => {
  if (!attributes || typeof attributes !== "object") {
    return [];
  }

  return Object.entries(attributes)
    .sort(([left], [right]) => {
      const leftIndex = attributeOrder.indexOf(left);
      const rightIndex = attributeOrder.indexOf(right);
      const leftRank = leftIndex === -1 ? attributeOrder.length : leftIndex;
      const rightRank = rightIndex === -1 ? attributeOrder.length : rightIndex;
      return leftRank - rightRank || left.localeCompare(right);
    })
    .map(([key, value]) => ({
      label: attributeLabels[key] || humanize(key),
      value: String(value),
    }));
};

const toDiscountPercent = (pricePaise, compareAtPricePaise) => {
  if (!compareAtPricePaise || compareAtPricePaise <= pricePaise) {
    return null;
  }
  return Math.round((1 - pricePaise / compareAtPricePaise) * 100);
};

const presentCategory = (row) => ({
  id: row.id,
  parentId: row.parent_id || null,
  name: row.name,
  slug: row.slug,
  description: row.description || null,
  imageUrl:
    row.image_url || (row.image_key ? getPublicUrl(row.image_key) : null),
  position: Number(row.position),
  productCount: Number(row.product_count || 0),
});

const presentProductSummary = (row) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  brand: row.brand,
  category: {
    id: row.category_id,
    name: row.category_name,
    slug: row.category_slug,
  },
  pricePaise: Number(row.price_paise),
  compareAtPricePaise:
    row.compare_at_price_paise === null ||
    row.compare_at_price_paise === undefined
      ? null
      : Number(row.compare_at_price_paise),
  discountPercent: toDiscountPercent(
    Number(row.price_paise),
    row.compare_at_price_paise === null ||
      row.compare_at_price_paise === undefined
      ? null
      : Number(row.compare_at_price_paise),
  ),
  currency: row.currency,
  inStock: Number(row.stock_quantity) > 0,
  stockQuantity: Number(row.stock_quantity),
  isFeatured: Boolean(row.is_featured),
  primaryImageUrl: row.primary_image_key
    ? getPublicUrl(row.primary_image_key)
    : null,
  ratingAverage: Number(row.rating_average || 0),
  reviewCount: Number(row.review_count || 0),
  attributes: toAttributes(row.attributes),
  createdAt: toIsoString(row.created_at),
});

const presentProductDetail = (row, imageRows) => ({
  ...presentProductSummary(row),
  description: row.description,
  images: imageRows.map((image) => ({
    id: image.id,
    url: getPublicUrl(image.storage_key),
    alt: image.alt_text,
    position: Number(image.position),
  })),
});

module.exports = {
  presentCategory,
  presentProductSummary,
  presentProductDetail,
};

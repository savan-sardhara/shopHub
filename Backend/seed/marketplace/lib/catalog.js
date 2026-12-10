const categoriesData = require('../data/categories');
const catalogData = require('../data/catalog');
const { newId } = require('../../../src/utils/id');
const { loadDataset } = require('./manifest');
const { bulkInsert } = require('./db');
const { daysAgo } = require('./dates');
const { uploadFile, uploadInBatches, productKey, categoryKey } = require('./storage');

const colors = [
  'Black',
  'White',
  'Blue',
  'Red',
  'Green',
  'Pink',
  'Brown',
  'Beige',
  'Grey',
  'Silver',
  'Gold',
  'Purple',
  'Orange',
  'Yellow',
  'Teal',
  'Olive',
  'Navy',
  'Maroon',
  'Cream',
  'Rose Gold',
];

const materialKeywords = [
  ['stainless steel', 'Stainless steel'],
  ['steel', 'Steel'],
  ['wooden', 'Wood'],
  ['wood', 'Wood'],
  ['teak', 'Teak wood'],
  ['oak', 'Oak wood'],
  ['bamboo', 'Bamboo'],
  ['ceramic', 'Ceramic'],
  ['marble', 'Marble'],
  ['glass', 'Glass'],
  ['cotton', 'Cotton'],
  ['linen', 'Linen'],
  ['silk', 'Silk'],
  ['wool', 'Wool'],
  ['leather', 'Leather'],
  ['denim', 'Denim'],
  ['fabric', 'Fabric'],
  ['plastic', 'Plastic'],
  ['aluminium', 'Aluminium'],
  ['aluminum', 'Aluminium'],
  ['brass', 'Brass'],
  ['copper', 'Copper'],
  ['silicone', 'Silicone'],
];

const hasWord = (text, word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`, 'i').test(text);

const detectColor = (text) => colors.find((color) => hasWord(text, color.toLowerCase())) || null;

const detectMaterial = (text) => {
  const match = materialKeywords.find(([keyword]) => hasWord(text, keyword));
  return match ? match[1] : null;
};

const manifestAttributes = (product, category) => {
  const attributes = { ...(catalogData.categoryCopy[category.slug]?.attributes || {}) };
  const text = `${product.title} ${product.description}`;
  if (product.categorySlug === 'groceries') {
    delete attributes.care;
  }
  if (product.categorySlug === 'motorcycle' || product.categorySlug === 'vehicle') {
    delete attributes.usage;
    delete attributes.care;
    delete attributes.origin;
  }
  const colourEligible = product.categorySlug !== 'groceries';
  const materialEligible = !['groceries', 'beauty', 'motorcycle', 'vehicle'].includes(
    product.categorySlug,
  );
  const color = colourEligible ? detectColor(text) : null;
  const material = materialEligible ? detectMaterial(text) : null;

  if (color) {
    attributes.colour = color;
  }
  if (material) {
    attributes.material = material;
  }

  switch (product.categorySlug) {
    case 'smartphones':
      attributes.condition = 'New, sealed';
      attributes.box_contents = 'Handset, charging cable and documents';
      attributes.warranty = '6-month seller warranty';
      break;
    case 'laptops':
      attributes.condition = 'New, sealed';
      attributes.box_contents = 'Laptop, charger and documents';
      attributes.warranty = '6-month seller warranty';
      break;
    case 'tablets':
      attributes.condition = 'New, sealed';
      attributes.warranty = '6-month seller warranty';
      break;
    case 'mobile-accessories':
      delete attributes.care;
      attributes.condition = 'New, sealed';
      attributes.compatibility = 'See listing for supported models';
      break;
    case 'headphones':
      attributes.connectivity = 'Wireless';
      attributes.battery = 'See listed play time';
      break;
    case 'speakers':
      attributes.connectivity = 'Bluetooth';
      attributes.power = 'Rechargeable';
      break;
    case 'fragrances':
      delete attributes.skin_type;
      attributes.concentration = 'Eau de Parfum';
      attributes.size = 'See pack details';
      attributes.notes = 'See listing';
      break;
    case 'skincare':
      attributes.use = 'Daily routine';
      attributes.patch_test = 'Recommended before first use';
      break;
    case 'beauty':
      attributes.finish = 'Natural';
      attributes.use = 'Everyday';
      break;
    case 'tops':
    case 'womens-dresses':
    case 'mens-shirts':
      attributes.style = 'Everyday';
      break;
    case 'mens-watches':
    case 'womens-watches':
      delete attributes.fit;
      attributes.style = 'Everyday';
      attributes.movement = 'See listing';
      attributes.warranty = 'Seller warranty as listed';
      attributes.strap = material || 'See listing';
      attributes.care = 'Wipe with a soft dry cloth';
      break;
    case 'womens-bags':
      delete attributes.fit;
      attributes.style = 'Everyday';
      attributes.compartments = 'See listing';
      attributes.care = 'Wipe with a soft dry cloth';
      break;
    case 'womens-jewellery':
      delete attributes.fit;
      attributes.style = 'Everyday';
      attributes.care = 'Keep dry; wipe with a soft cloth';
      attributes.occasion = 'Everyday';
      break;
    case 'sunglasses':
      delete attributes.fit;
      attributes.style = 'Everyday';
      attributes.frame = material || 'See listing';
      attributes.lens = 'UV protection as listed';
      attributes.care = 'Wipe with the supplied cloth';
      break;
    case 'womens-shoes':
    case 'mens-shoes':
      attributes.style = 'Everyday';
      break;
    case 'motorcycle':
      attributes.vehicle_type = 'Motorcycle';
      attributes.registration = 'Paperwork guidance included';
      attributes.inspection = 'Checked before dispatch';
      break;
    case 'vehicle':
      attributes.vehicle_type = 'Car';
      attributes.registration = 'Paperwork guidance included';
      attributes.inspection = 'Checked before dispatch';
      break;
    case 'kitchen-accessories':
      attributes.pack = 'Single piece';
      break;
    case 'groceries':
      attributes.pack = 'Sealed pack';
      attributes.quality = 'Quality-checked before dispatch';
      break;
    default:
      break;
  }

  return attributes;
};

const statusFor = (productId) => catalogData.statusOverrides[productId] || 'active';

const seedCatalog = async ({ client, identities, now, logger }) => {
  const dataset = loadDataset();
  if (dataset.missingImageFiles.length > 0) {
    throw new Error(
      `Missing product images:\n${dataset.missingImageFiles
        .map((image) => image.localPath)
        .join('\n')}`,
    );
  }

  const sellerByCategory = new Map(
    identities.sellers.map((seller) => [seller.ownsCategorySlug, seller]),
  );

  const productByManifestId = new Map(
    dataset.products.map((product) => [Number(product.productId), product]),
  );

  const categoryImageTasks = categoriesData.map((category) => async () => {
    const representative = productByManifestId.get(category.imageProductId);
    if (!representative) {
      throw new Error(`Representative product ${category.imageProductId} is held back`);
    }
    const primary = representative.images[0];
    const key = categoryKey(category.slug, primary.fileName);
    await uploadFile({ key, localPath: primary.localPath });
    return { categorySlug: category.slug, key };
  });

  logger.step(`Uploading ${categoryImageTasks.length} category images`);
  const categoryImages = await Promise.all(categoryImageTasks.map((task) => task()));
  const categoryImageBySlug = new Map(
    categoryImages.map((image) => [image.categorySlug, image.key]),
  );

  const categories = categoriesData.map((category, index) => ({
    id: newId(),
    parent_id: null,
    name: category.name,
    slug: category.slug,
    description: category.description,
    image_key: categoryImageBySlug.get(category.slug),
    position: index,
    is_active: true,
    created_at: daysAgo(500, now),
    updated_at: daysAgo(0, now),
  }));
  const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));

  const products = [];
  const images = [];
  const imageTasks = [];

  for (const product of dataset.products) {
    const seller = sellerByCategory.get(product.storeCategorySlug);
    const category = categoryBySlug.get(product.storeCategorySlug);
    if (!seller || !category) {
      throw new Error(`Missing seller or category for ${product.title}`);
    }

    const id = newId();
    const createdAt = daysAgo(12 + ((Number(product.productId) * 53) % 380), now);
    const status = statusFor(Number(product.productId));
    const stock = Object.hasOwn(catalogData.stockOverrides, product.productId)
      ? catalogData.stockOverrides[product.productId]
      : Math.max(1, Number(product.stock));

    const record = {
      id,
      category_id: category.id,
      seller_id: seller.storeId,
      brand: product.brand,
      title: product.title,
      slug: product.slug,
      description: product.description,
      price_paise: product.pricePaise,
      compare_at_price_paise: product.compareAtPricePaise,
      currency: 'INR',
      stock_quantity: stock,
      status,
      is_featured:
        status === 'active' && catalogData.featuredProductIds.includes(Number(product.productId)),
      attributes: JSON.stringify(manifestAttributes(product, product.storeCategory)),
      created_at: createdAt,
      updated_at: daysAgo(0, now),
    };
    products.push(record);

    product.images.forEach((image, position) => {
      const key = productKey(product, image.fileName);
      images.push({
        id: newId(),
        product_id: id,
        storage_key: key,
        alt_text: `${product.title}${position === 0 ? '' : ` — image ${position + 1}`}`,
        position,
        created_at: createdAt,
      });
      imageTasks.push(() => uploadFile({ key, localPath: image.localPath }));
    });
  }

  logger.step(`Uploading ${imageTasks.length} product images`);
  await uploadInBatches(imageTasks);

  await bulkInsert(
    client,
    'categories',
    [
      'id',
      'parent_id',
      'name',
      'slug',
      'description',
      'image_key',
      'position',
      'is_active',
      'created_at',
      'updated_at',
    ],
    categories,
  );

  await bulkInsert(
    client,
    'products',
    [
      'id',
      'category_id',
      'seller_id',
      'brand',
      'title',
      'slug',
      'description',
      'price_paise',
      'compare_at_price_paise',
      'currency',
      'stock_quantity',
      'status',
      'is_featured',
      'attributes',
      'created_at',
      'updated_at',
    ],
    products,
  );

  await bulkInsert(
    client,
    'product_images',
    ['id', 'product_id', 'storage_key', 'alt_text', 'position', 'created_at'],
    images,
  );

  const byManifestId = new Map(dataset.products.map((product, index) => [product.productId, products[index]]));

  return {
    dataset,
    categories,
    categoryBySlug,
    products,
    images,
    byManifestId,
    sellerByCategory,
    heldBack: dataset.heldBack,
  };
};

module.exports = { seedCatalog, manifestAttributes };

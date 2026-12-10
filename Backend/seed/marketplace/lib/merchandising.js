const { uploadFile, homepageKey } = require('./storage');
const homepageData = require('../data/homepage');

const seedMerchandising = async ({ client, catalog, logger }) => {
  const representative = catalog.dataset.products.find(
    (product) => Number(product.productId) === homepageData.heroProductId,
  );
  if (!representative || representative.images.length === 0) {
    throw new Error(`Homepage hero product ${homepageData.heroProductId} is unavailable`);
  }

  const primary = representative.images[0];
  const key = homepageKey(primary.fileName);
  await uploadFile({ key, localPath: primary.localPath });

  const config = {
    hero: {
      ...homepageData.hero,
      imageKey: key,
      imageUrl: null,
    },
    sections: homepageData.sections.map((section) => ({ ...section })),
  };

  await client.query(
    `INSERT INTO homepage_settings (id, config, updated_at)
     VALUES (true, $1, now())
     ON CONFLICT (id)
     DO UPDATE SET config = EXCLUDED.config, updated_at = now()`,
    [JSON.stringify(config)],
  );

  logger.step('Configured homepage hero and merchandising sections');
  return { config };
};

module.exports = { seedMerchandising };

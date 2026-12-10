const defaultConfig = () => ({
  hero: {
    eyebrow: "New season · Edition 01",
    title: "Objects for the considered home.",
    description:
      "Discover furniture, ceramics, textiles and small-batch objects from independent makers across India — chosen for how they live, not just how they look.",
    primaryLabel: "Explore new arrivals",
    primaryHref: "/shop?sort=newest",
    secondaryLabel: "Shop featured pieces",
    secondaryHref: "/shop?featured=true",
    imageUrl: null,
  },
  sections: [
    {
      type: "categories",
      visible: true,
      eyebrow: "Browse the departments",
      title: "Shop by category",
      description: "",
    },
    {
      type: "featured",
      visible: true,
      eyebrow: "The weekly edit",
      title: "Featured objects",
      description: "",
      limit: 8,
    },
    {
      type: "promo",
      visible: true,
      eyebrow: "A slower kind of marketplace",
      title: "Small batches. Honest materials. Makers we can name.",
      description:
        "Every piece is chosen for how it lives in a home — not just how it photographs. Browse the full catalog or start with a department above.",
      ctaLabel: "Explore the collection",
      ctaHref: "/shop",
      tone: "citrus",
    },
  ],
});

const sectionDefaults = () => {
  const config = defaultConfig();
  return Object.fromEntries(
    config.sections.map((section) => [section.type, section]),
  );
};

const normalizeConfig = (stored) => {
  const defaults = defaultConfig();
  if (!stored || typeof stored !== "object") {
    return defaults;
  }

  const hero = { ...defaults.hero, ...(stored.hero || {}) };
  const storedSections = Array.isArray(stored.sections) ? stored.sections : [];
  const known = sectionDefaults();
  const sections = storedSections
    .filter((section) => section && known[section.type])
    .map((section) => ({ ...known[section.type], ...section }));

  for (const fallback of defaults.sections) {
    if (!sections.some((section) => section.type === fallback.type)) {
      sections.push(fallback);
    }
  }

  return { hero, sections };
};

const getConfig = async () => {
  const model = require("./model");
  const row = await model.getSettings();
  return normalizeConfig(row?.config);
};

const presentSection = async (section) => {
  if (!section.visible) {
    return null;
  }

  if (section.type === "categories") {
    const catalogService = require("../catalog/service");
    return {
      type: "categories",
      eyebrow: section.eyebrow,
      title: section.title,
      description: section.description,
      categories: await catalogService.listCategories(),
    };
  }

  if (section.type === "featured") {
    const catalogService = require("../catalog/service");
    const result = await catalogService.listProducts({
      sort: "featured",
      featured: true,
      page: 1,
      limit: section.limit,
    });
    return {
      type: "featured",
      eyebrow: section.eyebrow,
      title: section.title,
      description: section.description,
      products: result.items,
    };
  }

  return {
    type: "promo",
    eyebrow: section.eyebrow,
    title: section.title,
    description: section.description,
    ctaLabel: section.ctaLabel,
    ctaHref: section.ctaHref,
    tone: section.tone,
  };
};

const getPublicHomepage = async () => {
  const config = await getConfig();
  const sections = await Promise.all(config.sections.map(presentSection));
  return {
    hero: config.hero,
    sections: sections.filter(Boolean),
  };
};

const getAdminHomepage = async () => {
  const model = require("./model");
  const row = await model.getSettings();
  return {
    config: normalizeConfig(row?.config),
    updatedAt: row?.updated_at || null,
  };
};

const updateHomepage = async (config) => {
  const model = require("./model");
  const normalized = normalizeConfig(config);
  const row = await model.saveSettings(normalized);
  return {
    config: normalizeConfig(row.config),
    updatedAt: row.updated_at,
  };
};

module.exports = {
  defaultConfig,
  normalizeConfig,
  getConfig,
  getPublicHomepage,
  getAdminHomepage,
  updateHomepage,
};

const { z } = require("zod");
const { homepageSchema } = require("../homepage/validation");

const nullableText = (max) =>
  z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().trim().max(max).nullable().optional(),
  );

const imageUrl = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().url().max(500).nullable().optional(),
);

const categoryIdParams = z.object({
  id: z.string().uuid("must be a valid category id"),
});

const createCategoryBody = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().max(180).optional(),
  description: nullableText(2000),
  imageUrl,
  position: z.coerce.number().int().min(0).max(10000).default(0),
  isActive: z.boolean().default(true),
});

const updateCategoryBody = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    slug: z.string().trim().max(180).optional(),
    description: nullableText(2000),
    imageUrl,
    position: z.coerce.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

const adminProductListQuery = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["draft", "active", "archived"]).optional(),
  categoryId: z.string().uuid().optional(),
  featured: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const productIdParams = z.object({
  id: z.string().uuid("must be a valid product id"),
});

const featureProductBody = z.object({
  isFeatured: z.boolean(),
});

const updateHomepageBody = z.object({ config: homepageSchema });

module.exports = {
  categoryIdParams,
  createCategoryBody,
  updateCategoryBody,
  adminProductListQuery,
  productIdParams,
  featureProductBody,
  updateHomepageBody,
};

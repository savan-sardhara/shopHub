const { z } = require('zod');

const uuid = z.string().uuid();
const productStatus = z.enum(['draft', 'active']);

const imageSchema = z.object({
  storageKey: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .regex(/^products\//, 'must be an uploaded product image'),
  alt: z.string().trim().min(1).max(240),
});

const attributesSchema = z.record(
  z.string().trim().min(1).max(40),
  z.string().trim().max(160),
);

const productFields = {
  categoryId: uuid,
  title: z.string().trim().min(3).max(240),
  brand: z.string().trim().min(1).max(160),
  description: z.string().trim().min(10).max(5000),
  pricePaise: z.coerce.number().int().min(100).max(100000000),
  compareAtPricePaise: z.coerce.number().int().min(100).max(100000000).nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0).max(1000000),
  status: productStatus.default('draft'),
  attributes: attributesSchema.default({}),
  images: z.array(imageSchema).min(1).max(4),
};

const compareAtPriceIssue = (value, ctx) => {
  if (value.compareAtPricePaise !== null && value.compareAtPricePaise !== undefined) {
    if (value.compareAtPricePaise <= value.pricePaise) {
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPricePaise'],
        message: 'compareAtPricePaise must be greater than pricePaise',
      });
    }
  }
};

const createProductBody = z.object(productFields).superRefine(compareAtPriceIssue);

const updateProductBody = z
  .object({
    ...productFields,
    categoryId: productFields.categoryId.optional(),
    title: productFields.title.optional(),
    brand: productFields.brand.optional(),
    description: productFields.description.optional(),
    pricePaise: productFields.pricePaise.optional(),
    stockQuantity: productFields.stockQuantity.optional(),
    status: productStatus.optional(),
    attributes: attributesSchema.optional(),
    images: z.array(imageSchema).min(1).max(4).optional(),
  })
  .partial()
  .superRefine((value, ctx) => {
    if (Object.keys(value).length === 0) {
      ctx.addIssue({ code: 'custom', message: 'Provide at least one field to update' });
      return;
    }
    if (value.pricePaise !== undefined) {
      compareAtPriceIssue(value, ctx);
    }
  });

const productParams = z.object({ id: uuid });

const listQuery = z.object({
  status: z.enum(['draft', 'active', 'archived']).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const uploadBody = z.object({
  filename: z.string().trim().min(1).max(160),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  size: z.coerce.number().int().min(1).max(5 * 1024 * 1024),
});

module.exports = {
  createProductBody,
  updateProductBody,
  productParams,
  listQuery,
  uploadBody,
};

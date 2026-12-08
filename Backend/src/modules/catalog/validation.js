const { z } = require('zod');

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slugParams = z.object({
  slug: z.string().trim().min(1).max(260).regex(slugPattern, 'must be a valid slug'),
});

const productListQuery = z
  .object({
    category: z.string().trim().max(180).regex(slugPattern, 'must be a valid slug').optional(),
    q: z.string().trim().max(120).optional(),
    min_price: z.coerce
      .number()
      .int()
      .min(0)
      .transform((value) => value * 100)
      .optional(),
    max_price: z.coerce
      .number()
      .int()
      .min(0)
      .transform((value) => value * 100)
      .optional(),
    sort: z.enum(['featured', 'newest', 'price_asc', 'price_desc', 'name']).default('featured'),
    featured: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(24),
  })
  .superRefine((value, ctx) => {
    if (
      value.min_price !== undefined &&
      value.max_price !== undefined &&
      value.min_price > value.max_price
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['min_price'],
        message: 'min_price must be less than or equal to max_price',
      });
    }
  });

module.exports = { slugParams, productListQuery };

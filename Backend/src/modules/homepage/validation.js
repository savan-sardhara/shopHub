const { z } = require('zod');

const text = (max) => z.string().trim().max(max);
const requiredText = (max) => z.string().trim().min(1).max(max);

const href = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(
    (value) => value.startsWith('/') || /^https?:\/\//i.test(value),
    'must be an internal path or http(s) URL',
  );

const imageUrl = z
  .union([z.literal(''), z.null(), z.string().trim().url().max(500)])
  .transform((value) => value || null)
  .default(null);

const imageKey = z
  .union([
    z.literal(''),
    z.null(),
    z
      .string()
      .trim()
      .max(500)
      .regex(/^homepage\//, 'must be an uploaded homepage image'),
  ])
  .transform((value) => value || null)
  .default(null);

const heroSchema = z.object({
  eyebrow: text(120).default(''),
  title: requiredText(240),
  description: text(1000).default(''),
  primaryLabel: requiredText(80),
  primaryHref: href,
  secondaryLabel: text(80).default(''),
  secondaryHref: z.union([z.literal(''), href]).default(''),
  imageKey,
  imageUrl,
});

const baseSection = {
  visible: z.boolean().default(true),
  eyebrow: text(120).default(''),
  title: requiredText(160),
  description: text(1000).default(''),
};

const categoriesSection = z.object({
  type: z.literal('categories'),
  ...baseSection,
});

const featuredSection = z.object({
  type: z.literal('featured'),
  ...baseSection,
  limit: z.coerce.number().int().min(1).max(24).default(8),
});

const promoTone = z.enum(['forest', 'citrus', 'surface']);

const promoSection = z.object({
  type: z.literal('promo'),
  ...baseSection,
  ctaLabel: requiredText(80),
  ctaHref: href,
  tone: promoTone.default('citrus'),
});

const sectionSchema = z.discriminatedUnion('type', [
  categoriesSection,
  featuredSection,
  promoSection,
]);

const homepageSchema = z
  .object({
    hero: heroSchema,
    sections: z.array(sectionSchema).min(1).max(3),
  })
  .superRefine((value, ctx) => {
    const seen = new Set();
    value.sections.forEach((section, index) => {
      if (seen.has(section.type)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'type'],
          message: 'section type must be unique',
        });
      }
      seen.add(section.type);
    });
    if (seen.size !== 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['sections'],
        message: 'categories, featured, and promo sections are required',
      });
    }
  });

const updateHomepageBody = z.object({ config: homepageSchema });

module.exports = { homepageSchema, updateHomepageBody };

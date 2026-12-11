const { z } = require('zod');

const applyBody = z.object({
  storeName: z.string().trim().min(3).max(160),
  description: z
    .preprocess(
      (value) => (value === '' ? null : value),
      z.string().trim().max(2000).nullable().optional(),
    )
    .optional(),
});

const nullableText = (max) =>
  z.preprocess(
    (value) => (value === '' ? null : value),
    z.string().trim().max(max).nullable().optional(),
  );

const updateProfileBody = z
  .object({
    storeName: z.string().trim().min(3).max(160).optional(),
    description: nullableText(2000),
    supportEmail: z.preprocess(
      (value) => (value === '' ? null : value),
      z.string().trim().toLowerCase().max(254).email().nullable().optional(),
    ),
    supportPhone: nullableText(20),
    orderProcessingDays: z.coerce.number().int().min(1).max(14).optional(),
    returnWindowDays: z.coerce.number().int().min(0).max(60).optional(),
    shippingPolicy: nullableText(3000),
    returnPolicy: nullableText(3000),
    notifyNewOrders: z.boolean().optional(),
    notifyLowStock: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

const listQuery = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'suspended']).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const sellerParams = z.object({
  id: z.string().uuid('must be a valid seller id'),
});

const sellerMessageBody = z.object({
  body: z.string().trim().min(2).max(2000),
});

const moderateBody = z
  .object({
    status: z.enum(['approved', 'rejected']),
    rejectionReason: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'rejected' && !value.rejectionReason) {
      ctx.addIssue({
        code: 'custom',
        path: ['rejectionReason'],
        message: 'is required when rejecting an application',
      });
    }
  });

module.exports = {
  applyBody,
  updateProfileBody,
  listQuery,
  sellerParams,
  sellerMessageBody,
  moderateBody,
};

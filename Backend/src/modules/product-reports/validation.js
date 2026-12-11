const { z } = require('zod');
const { slugParams } = require('../catalog/validation');

const reportStatus = z.enum(['open', 'reviewing', 'resolved', 'dismissed']);

const createReportBody = z.object({
  reason: z
    .enum(['counterfeit', 'prohibited', 'misleading', 'damaged', 'wrong_category', 'other'])
    .default('other'),
  details: z.string().trim().min(10, 'Share at least 10 characters').max(1500),
});

const reportListQuery = z.object({
  status: reportStatus.optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const reportParams = z.object({
  id: z.string().uuid('must be a valid report id'),
});

const updateReportBody = z
  .object({
    status: reportStatus.optional(),
    adminNote: z.preprocess(
      (value) => (value === '' ? null : value),
      z.string().trim().max(1000).nullable().optional(),
    ),
  })
  .refine((value) => value.status !== undefined || value.adminNote !== undefined, {
    message: 'At least one field is required',
  });

module.exports = {
  slugParams,
  createReportBody,
  reportListQuery,
  reportParams,
  updateReportBody,
};

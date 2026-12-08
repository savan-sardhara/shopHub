const { z } = require('zod');

const idParams = z.object({
  id: z.coerce.number().int().positive(),
});

const createBody = z.object({
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullish(),
});

const updateBody = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(5000).nullish(),
});

module.exports = { idParams, createBody, updateBody };

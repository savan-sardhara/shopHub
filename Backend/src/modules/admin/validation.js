const { z } = require('zod');

const dashboardQuery = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((value) => [7, 30, 90].includes(value), {
      message: 'must be 7, 30, or 90',
    })
    .default(30),
});

module.exports = { dashboardQuery };

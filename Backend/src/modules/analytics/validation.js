const { z } = require('zod');

const pageView = z.object({
  visitorId: z.string().uuid('must be a valid visitor id'),
  sessionId: z.string().uuid('must be a valid session id'),
  path: z.string().trim().min(1).max(300),
  referrer: z
    .preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().trim().max(300).optional(),
    )
    .optional(),
});

const eventsBody = z.object({
  events: z.array(pageView).min(1).max(20),
});

module.exports = { pageView, eventsBody };

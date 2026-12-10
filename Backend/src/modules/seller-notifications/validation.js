const { z } = require('zod');

const notificationKind = z.enum(['orders', 'reviews', 'returns']);

const markSeenBody = z.object({
  kind: notificationKind,
});

module.exports = { notificationKind, markSeenBody };

const { z } = require('zod');

const verifyPaymentBody = z.object({
  razorpayOrderId: z.string().trim().min(1, 'is required'),
  razorpayPaymentId: z.string().trim().min(1, 'is required'),
  razorpaySignature: z.string().trim().min(1, 'is required'),
});

module.exports = { verifyPaymentBody };

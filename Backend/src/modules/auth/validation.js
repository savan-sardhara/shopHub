const { z } = require('zod');

const email = z.string().trim().toLowerCase().email('must be a valid email address').max(254);

const phone = z
  .string()
  .trim()
  .min(7)
  .max(20)
  .regex(/^[+0-9][0-9\s-]*$/, 'must be a valid phone number');

const optionalPhone = z.preprocess((value) => (value === '' ? undefined : value), phone.optional());

const nullableText = (max) =>
  z.preprocess(
    (value) => (value === '' ? null : value),
    z.string().trim().max(max).nullable().optional(),
  );

const registerBody = z.object({
  email,
  password: z.string().min(8, 'must be at least 8 characters').max(72),
  fullName: z.string().trim().min(2).max(160),
  phone: optionalPhone,
});

const loginBody = z.object({
  email,
  password: z.string().min(1, 'is required').max(72),
});

const actionToken = z.string().trim().min(20, 'must be a valid token').max(512);

const forgotPasswordBody = z.object({ email });

const resetPasswordBody = z.object({
  token: actionToken,
  password: z.string().min(8, 'must be at least 8 characters').max(72),
});

const verifyEmailBody = z.object({ token: actionToken });

const resendVerificationBody = z.object({ email });

const updateProfileBody = z
  .object({
    fullName: z.string().trim().min(2).max(160).optional(),
    email: email.optional(),
    phone: z.union([phone, z.null()]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

const addressFields = {
  label: z.string().trim().min(1).max(40).optional(),
  fullName: z.string().trim().min(2).max(160),
  phone,
  line1: z.string().trim().min(3).max(240),
  line2: nullableText(240),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  postalCode: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, 'must be a valid 6-digit PIN code'),
  country: z.string().trim().length(2).toUpperCase().optional(),
  isDefault: z.boolean().optional(),
};

const createAddressBody = z.object(addressFields);

const updateAddressBody = z
  .object({
    ...addressFields,
    fullName: addressFields.fullName.optional(),
    phone: addressFields.phone.optional(),
    line1: addressFields.line1.optional(),
    city: addressFields.city.optional(),
    state: addressFields.state.optional(),
    postalCode: addressFields.postalCode.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

const addressParams = z.object({
  id: z.string().uuid('must be a valid address id'),
});

module.exports = {
  registerBody,
  loginBody,
  forgotPasswordBody,
  resetPasswordBody,
  verifyEmailBody,
  resendVerificationBody,
  updateProfileBody,
  createAddressBody,
  updateAddressBody,
  addressParams,
};

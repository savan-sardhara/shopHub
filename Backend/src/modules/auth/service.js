const crypto = require('node:crypto');
const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const { hashPassword, verifyPassword } = require('../../utils/password');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  refreshTokenExpiresAt,
} = require('../../utils/tokens');
const { withTransaction } = require('../../config/db');
const usersModel = require('../users/model');
const usersService = require('../users/service');
const { presentUser } = require('../users/presenter');
const refreshTokenModel = require('./refresh-token.model');
const authActionTokenModel = require('./auth-action-token.model');
const analyticsService = require('../analytics/service');
const emailService = require('../email/service');
const config = require('../../config/env');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const createActionToken = async ({ userId, type, ttlMinutes }) => {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  await withTransaction(async (client) => {
    await authActionTokenModel.invalidateActive({ userId, type }, client);
    await authActionTokenModel.create(
      {
        id: newId(),
        userId,
        type,
        tokenHash,
        expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
      },
      client,
    );
  });
  return rawToken;
};

const sendVerification = async (user) => {
  try {
    const token = await createActionToken({
      userId: user.id,
      type: 'email_verification',
      ttlMinutes: config.mail.verificationTtlMinutes,
    });
    await emailService.sendVerificationEmail({ user, token });
  } catch (error) {
    console.error('Verification email failed', error.message);
  }
};

const issueTokens = async ({ user, userAgent, ipAddress, client }) => {
  const refreshTokenId = newId();
  const refreshToken = signRefreshToken({ sub: user.id, jti: refreshTokenId });
  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    email: user.email,
  });

  await refreshTokenModel.create(
    {
      id: refreshTokenId,
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      userAgent,
      ipAddress,
      expiresAt: refreshTokenExpiresAt(),
    },
    client,
  );

  return { accessToken, refreshToken };
};

const register = async (input, meta = {}) => {
  const passwordHash = await hashPassword(input.password);

  try {
    const result = await withTransaction(async (client) => {
      const existing = await usersModel.findUserByEmail(input.email, client);
      if (existing) {
        throw ApiError.conflict('An account with this email already exists');
      }

      const user = await usersModel.createUser(
        {
          id: newId(),
          email: input.email,
          passwordHash,
          fullName: input.fullName,
          phone: input.phone ?? null,
        },
        client,
      );

      const sessionUser = await usersService.getProfile(user.id, client);
      const tokens = await issueTokens({ user, ...meta, client });
      return { user: sessionUser, ...tokens };
    });

    void sendVerification(result.user);
    void analyticsService.recordAuthEvent({
      type: 'register',
      userId: result.user.id,
    });
    return result;
  } catch (error) {
    if (error.code === '23505') {
      throw ApiError.conflict('An account with this email already exists');
    }
    throw error;
  }
};

const login = async (input, meta = {}) => {
  const user = await usersModel.findUserByEmail(input.email);
  const passwordMatches = user ? await verifyPassword(input.password, user.password_hash) : false;

  if (!user || !passwordMatches) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  if (user.status !== 'active') {
    throw ApiError.forbidden('This account is suspended', {
      code: 'account_suspended',
    });
  }

  if (config.mail.verificationRequired && !user.email_verified_at) {
    throw ApiError.forbidden('Please verify your email address before signing in', {
      code: 'email_not_verified',
    });
  }

  await usersModel.touchLastLogin(user.id);
  const sessionUser = await usersService.getProfile(user.id);
  const tokens = await issueTokens({ user, ...meta });
  void analyticsService.recordAuthEvent({ type: 'login', userId: user.id });
  return { user: sessionUser, ...tokens };
};

const refresh = async (rawToken, meta = {}) => {
  if (!rawToken) {
    throw ApiError.unauthorized('Refresh token required', {
      code: 'invalid_refresh_token',
    });
  }

  let payload;
  try {
    payload = verifyRefreshToken(rawToken);
  } catch (error) {
    throw ApiError.unauthorized('Invalid or expired refresh token', {
      code: 'invalid_refresh_token',
    });
  }

  if (!payload.jti) {
    throw ApiError.unauthorized('Invalid refresh token', {
      code: 'invalid_refresh_token',
    });
  }

  return withTransaction(async (client) => {
    const claimed = await refreshTokenModel.claimForRotation(
      {
        id: payload.jti,
        userId: payload.sub,
        tokenHash: hashToken(rawToken),
      },
      client,
    );

    if (!claimed) {
      throw ApiError.unauthorized('Refresh token is no longer valid', {
        code: 'invalid_refresh_token',
      });
    }

    const user = await usersModel.findUserById(payload.sub, client);
    if (!user) {
      throw ApiError.unauthorized('Account is no longer available');
    }
    if (user.status !== 'active') {
      throw ApiError.forbidden('This account is suspended', {
        code: 'account_suspended',
      });
    }

    const sessionUser = await usersService.getProfile(user.id, client);
    const tokens = await issueTokens({ user, ...meta, client });
    return { user: sessionUser, ...tokens };
  });
};

const logout = async (rawToken) => {
  if (!rawToken) {
    return;
  }

  try {
    const payload = verifyRefreshToken(rawToken);
    if (!payload.jti) {
      return;
    }
    await refreshTokenModel.revoke({
      id: payload.jti,
      userId: payload.sub,
      tokenHash: hashToken(rawToken),
    });
  } catch (error) {
    // Expired or malformed cookies are cleared by the controller without touching the database.
  }
};

const verifyEmail = async (token) => {
  let user;
  try {
    user = await withTransaction(async (client) => {
      const record = await authActionTokenModel.consume(
        { tokenHash: hashToken(token), type: 'email_verification' },
        client,
      );
      if (!record) {
        throw ApiError.badRequest('This verification link is invalid or has expired', {
          code: 'invalid_action_token',
        });
      }
      return usersModel.markEmailVerified(record.user_id, client);
    });
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw error;
  }

  if (!user) {
    throw ApiError.badRequest('This verification link is no longer valid', {
      code: 'invalid_action_token',
    });
  }

  void emailService.sendWelcomeEmail({ user: presentUser(user) }).catch((error) => {
    console.error('Welcome email failed', error.message);
  });

  return { verified: true, user: await usersService.getProfile(user.id) };
};

const resendVerification = async (email) => {
  const user = await usersModel.findUserByEmail(email);
  if (!user || user.email_verified_at || user.status !== 'active') {
    return { sent: true };
  }

  await sendVerification(presentUser(user));
  return { sent: true };
};

const forgotPassword = async (email) => {
  const user = await usersModel.findUserByEmail(email);
  if (!user || user.status !== 'active') {
    return { sent: true };
  }

  try {
    const token = await createActionToken({
      userId: user.id,
      type: 'password_reset',
      ttlMinutes: config.mail.passwordResetTtlMinutes,
    });
    await emailService.sendPasswordResetEmail({
      user: presentUser(user),
      token,
    });
  } catch (error) {
    console.error('Password reset email failed', error.message);
  }

  return { sent: true };
};

const resetPassword = async ({ token, password }) => {
  const passwordHash = await hashPassword(password);
  let user;

  user = await withTransaction(async (client) => {
    const record = await authActionTokenModel.consume(
      { tokenHash: hashToken(token), type: 'password_reset' },
      client,
    );
    if (!record) {
      throw ApiError.badRequest('This reset link is invalid or has expired', {
        code: 'invalid_action_token',
      });
    }

    const updated = await usersModel.updatePassword(record.user_id, passwordHash, client);
    if (!updated) {
      throw ApiError.badRequest('This reset link is no longer valid', {
        code: 'invalid_action_token',
      });
    }

    const verified = await usersModel.markEmailVerified(updated.id, client);
    await refreshTokenModel.revokeAllForUser(updated.id, client);
    return verified;
  });

  void emailService.sendPasswordChangedEmail({ user: presentUser(user) }).catch((error) => {
    console.error('Password changed email failed', error.message);
  });

  return { reset: true };
};

const me = async (userId) => usersService.getProfile(userId);

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
};

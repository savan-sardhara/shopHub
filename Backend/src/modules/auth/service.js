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
const refreshTokenModel = require('./refresh-token.model');
const analyticsService = require('../analytics/service');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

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

    void analyticsService.recordAuthEvent({ type: 'register', userId: result.user.id });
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
    throw ApiError.forbidden('This account is suspended', { code: 'account_suspended' });
  }

  await usersModel.touchLastLogin(user.id);
  const sessionUser = await usersService.getProfile(user.id);
  const tokens = await issueTokens({ user, ...meta });
  void analyticsService.recordAuthEvent({ type: 'login', userId: user.id });
  return { user: sessionUser, ...tokens };
};

const refresh = async (rawToken, meta = {}) => {
  if (!rawToken) {
    throw ApiError.unauthorized('Refresh token required', { code: 'invalid_refresh_token' });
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
    throw ApiError.unauthorized('Invalid refresh token', { code: 'invalid_refresh_token' });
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
      throw ApiError.forbidden('This account is suspended', { code: 'account_suspended' });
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

const me = async (userId) => usersService.getProfile(userId);

module.exports = { register, login, refresh, logout, me };

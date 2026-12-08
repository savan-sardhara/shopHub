const express = require('express');
const request = require('supertest');
const { authenticate } = require('../src/middleware/auth');
const authorize = require('../src/middleware/authorize');
const { errorHandler } = require('../src/middleware/errorHandler');
const { signAccessToken, signRefreshToken } = require('../src/utils/tokens');

const buildApp = () => {
  const app = express();
  app.get('/me', authenticate, (req, res) => {
    res.json({ success: true, data: req.user });
  });
  app.get('/admin', authenticate, authorize('admin'), (req, res) => {
    res.json({ success: true, data: { ok: true } });
  });
  app.use(errorHandler);
  return app;
};

const tokenFor = (role) =>
  signAccessToken({ sub: 'user-123', role, email: 'user@example.com' });

describe('auth middleware', () => {
  const app = buildApp();

  it('accepts a valid bearer token', async () => {
    const response = await request(app)
      .get('/me')
      .set('authorization', `Bearer ${tokenFor('customer')}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id: 'user-123',
      role: 'customer',
      email: 'user@example.com',
    });
  });

  it('rejects missing credentials', async () => {
    const response = await request(app).get('/me');
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('Authentication required');
  });

  it('rejects invalid credentials', async () => {
    const response = await request(app).get('/me').set('authorization', 'Bearer nope');
    expect(response.status).toBe(401);
    expect(response.body.error.details.code).toBe('invalid_token');
  });

  it('rejects a refresh token used as an access token', async () => {
    const refreshToken = signRefreshToken({ sub: 'user-123', jti: 'token-123' });
    const response = await request(app)
      .get('/me')
      .set('authorization', `Bearer ${refreshToken}`);

    expect(response.status).toBe(401);
    expect(response.body.error.details.code).toBe('invalid_token');
  });

  it('enforces roles', async () => {
    const response = await request(app)
      .get('/admin')
      .set('authorization', `Bearer ${tokenFor('customer')}`);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toContain('permission');
  });
});

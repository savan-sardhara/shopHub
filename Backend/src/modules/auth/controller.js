const config = require('../../config/env');
const { sendSuccess } = require('../../utils/response');
const { refreshCookieOptions, clearRefreshCookieOptions } = require('../../utils/tokens');
const authService = require('./service');

const requestMeta = (req) => ({
  userAgent: req.get('user-agent') || null,
  ipAddress: req.ip || null,
});

const readRefreshCookie = (req) => req.cookies?.[config.auth.refreshCookieName] || null;

const setRefreshCookie = (res, refreshToken) => {
  res.cookie(config.auth.refreshCookieName, refreshToken, refreshCookieOptions());
};

const clearRefreshCookie = (res) => {
  res.clearCookie(config.auth.refreshCookieName, clearRefreshCookieOptions());
};

const sessionResponse = ({ refreshToken, ...session }) => session;

const register = async (req, res) => {
  const session = await authService.register(req.validated.body, requestMeta(req));
  setRefreshCookie(res, session.refreshToken);
  sendSuccess(res, sessionResponse(session), 201);
};

const login = async (req, res) => {
  const session = await authService.login(req.validated.body, requestMeta(req));
  setRefreshCookie(res, session.refreshToken);
  sendSuccess(res, sessionResponse(session));
};

const refresh = async (req, res) => {
  const session = await authService.refresh(readRefreshCookie(req), requestMeta(req));
  setRefreshCookie(res, session.refreshToken);
  sendSuccess(res, sessionResponse(session));
};

const logout = async (req, res) => {
  await authService.logout(readRefreshCookie(req));
  clearRefreshCookie(res);
  sendSuccess(res, { loggedOut: true });
};

const me = async (req, res) => {
  const user = await authService.me(req.user.id);
  sendSuccess(res, { user });
};

const forgotPassword = async (req, res) => {
  const result = await authService.forgotPassword(req.validated.body.email);
  sendSuccess(res, result, 202);
};

const resetPassword = async (req, res) => {
  const result = await authService.resetPassword(req.validated.body);
  sendSuccess(res, result);
};

const verifyEmail = async (req, res) => {
  const result = await authService.verifyEmail(req.validated.body.token);
  sendSuccess(res, result);
};

const resendVerification = async (req, res) => {
  const result = await authService.resendVerification(req.validated.body.email);
  sendSuccess(res, result, 202);
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
};

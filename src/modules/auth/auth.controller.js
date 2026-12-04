import { env } from '../../config/env.js';
import { assertNonEmptyPayload, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as auth from './auth.service.js';

const COOKIE = 'refreshToken';
const cookieOptions = { httpOnly: true, secure: env.isProduction, sameSite: 'lax', path: '/api/v1/auth' };

const meta = (req) => ({ userAgent: req.get('user-agent'), ip: req.ip });

function sendTokens(res, status, message, { accessToken, refreshToken, user }) {
  res.cookie(COOKIE, refreshToken, { ...cookieOptions, maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000 });
  return sendSuccess(res, { status, message, data: { accessToken, user } });
}

export const register = async (req, res) =>
  sendTokens(res, 201, 'Account registered successfully.', await auth.register(req.valid.body, meta(req)));

export const login = async (req, res) =>
  sendTokens(res, 200, 'Logged in successfully.', await auth.login(req.valid.body, meta(req)));

export const refresh = async (req, res) =>
  sendTokens(res, 200, 'Session refreshed successfully.', await auth.refresh(req.cookies[COOKIE], meta(req)));

export const logout = async (req, res) => {
  await auth.logout(req.cookies[COOKIE]);
  res.clearCookie(COOKIE, cookieOptions);
  return sendNoContent(res, 'Logged out successfully.');
};

export const me = (req, res) =>
  sendSuccess(res, { message: 'Profile fetched successfully.', data: req.user });

export const updateProfile = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'profile');
  const data = await auth.updateProfile(req.user, req.valid.body);
  return sendSuccess(res, { message: 'Profile updated successfully.', data });
};

export const changePassword = async (req, res) =>
  sendTokens(
    res,
    200,
    'Password changed successfully. All previous sessions were signed out.',
    await auth.changePassword(req.user, req.valid.body, meta(req)),
  );

export const updatePasswordWithCredentials = async (req, res) => {
  const data = await auth.updatePasswordWithCredentials(req.valid.body);
  return sendSuccess(res, {
    message: 'Password updated successfully. Please sign in with your new password.',
    data,
  });
};

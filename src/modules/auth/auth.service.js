import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { CUSTOMER_ROLE } from '../roles/role.constants.js';
import { Role } from '../roles/role.model.js';
import { User } from '../users/user.model.js';
import { hashPassword } from '../users/user.service.js';
import { Session } from './session.model.js';

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const UNKNOWN_USER_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 12);
const invalidSession = () => new ApiError(401, 'Session expired, please log in again');
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const revokeAll = (userId) => Session.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });

async function issueTokens(user, meta) {
  const refreshToken = randomBytes(48).toString('base64url');
  await Session.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000),
    ...meta,
  });
  const accessToken = jwt.sign({}, env.jwtAccessSecret, {
    subject: String(user._id),
    expiresIn: env.accessTokenTtl,
    algorithm: 'HS256',
  });
  return { accessToken, refreshToken, user };
}

export async function register({ password, ...data }, meta) {
  const role = await Role.findOne({ name: CUSTOMER_ROLE });
  const user = await User.create({ ...data, role: role._id, passwordHash: await hashPassword(password) });
  return issueTokens(await user.populate('role'), meta);
}

export async function login({ email, password }, meta) {
  const user = await User.findOne({ email }).select('+passwordHash').populate('role');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? UNKNOWN_USER_HASH);
  if (!user || !matches || !user.isActive || user.deletedAt) throw new ApiError(401, 'Invalid email or password');
  return issueTokens(user, meta);
}

export async function refresh(refreshToken, meta) {
  if (!refreshToken) throw invalidSession();
  const session = await Session.findOne({ tokenHash: hashToken(refreshToken) });
  if (!session || session.expiresAt < new Date()) throw invalidSession();
  // A refresh token is single-use; seeing a used one again means it was copied, so end every session.
  if (session.revokedAt) {
    await revokeAll(session.user);
    throw invalidSession();
  }
  const rotated = await Session.findOneAndUpdate({ _id: session._id, revokedAt: null }, { revokedAt: new Date() });
  const user = rotated && (await User.findOne({ _id: session.user, isActive: true, deletedAt: null }).populate('role'));
  if (!user) throw invalidSession();
  return issueTokens(user, meta);
}

export const logout = (refreshToken) =>
  refreshToken && Session.updateOne({ tokenHash: hashToken(refreshToken), revokedAt: null }, { revokedAt: new Date() });

export async function updateProfile(user, data) {
  return User.findByIdAndUpdate(user._id, data, { returnDocument: 'after' })
    .select('name email phone role branch isActive')
    .populate({ path: 'role', select: 'name label permissions' })
    .lean();
}

export async function changePassword(user, { currentPassword, newPassword }, meta) {
  const { passwordHash } = await User.findById(user._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, passwordHash))) throw new ApiError(401, 'Current password is incorrect');
  await User.updateOne({ _id: user._id }, { passwordHash: await hashPassword(newPassword) });
  await revokeAll(user._id);
  return issueTokens(user, meta);
}

export async function updatePasswordWithCredentials({ email, currentPassword, newPassword }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(currentPassword, user?.passwordHash ?? UNKNOWN_USER_HASH);
  if (!user || !matches || !user.isActive || user.deletedAt) {
    throw new ApiError(401, 'Invalid email or current password');
  }
  if (currentPassword === newPassword) {
    throw new ApiError(422, 'New password must be different from your current password.');
  }
  await User.updateOne({ _id: user._id }, { passwordHash: await hashPassword(newPassword) });
  await revokeAll(user._id);
  return { email: user.email, updated: true };
}

import bcrypt from 'bcrypt';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ApiError } from '../../utils/ApiError.js';
import {
  sendLoginEmail,
  sendLogoutEmail,
  sendPasswordOtpEmail,
  sendPasswordUpdatedEmail,
} from '../../utils/mailer.js';
import { CUSTOMER_ROLE } from '../roles/role.constants.js';
import { Role } from '../roles/role.model.js';
import { User } from '../users/user.model.js';
import { hashPassword } from '../users/user.service.js';
import { PasswordOtp } from './passwordOtp.model.js';
import { Session } from './session.model.js';

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const UNKNOWN_USER_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 12);
const invalidSession = () => new ApiError(401, 'Session expired, please log in again');
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const revokeAll = (userId) => Session.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });

async function issueTokens(user, meta) {
  const refreshToken = randomBytes(48).toString('base64url');
  const refreshTtlDays = Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30);
  await Session.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + refreshTtlDays * 24 * 60 * 60 * 1000),
    ...meta,
  });
  const accessToken = jwt.sign({}, process.env.JWT_ACCESS_SECRET, {
    subject: String(user._id),
    expiresIn: process.env.ACCESS_TOKEN_TTL ?? '15m',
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
  const tokens = await issueTokens(user, meta);
  void sendLoginEmail({
    to: user.email,
    name: user.name,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  }).catch(() => {});
  return tokens;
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

export async function logout(refreshToken, { accessToken, ip, userAgent } = {}) {
  let targetUser = null;
  if (refreshToken) {
    const revoked = await Session.findOneAndUpdate(
      { tokenHash: hashToken(refreshToken), revokedAt: null },
      { revokedAt: new Date() },
    ).populate('user', 'name email');
    if (revoked?.user?.email) targetUser = revoked.user;
  }

  if (!targetUser && accessToken) {
    try {
      const payload = jwt.verify(accessToken, process.env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
      targetUser = await User.findById(payload.sub).select('name email').lean();
    } catch {
      // Ignore expired/invalid token on logout
    }
  }

  if (targetUser?.email) {
    void sendLogoutEmail({
      to: targetUser.email,
      name: targetUser.name,
      ip,
      userAgent,
    }).catch(() => {});
  }
}

export async function updateProfile(user, data) {
  return User.findByIdAndUpdate(user._id, data, { returnDocument: 'after' })
    .select('name email phone role branch sidebarPages isActive')
    .populate({ path: 'role', select: 'name label permissions sidebarPages' })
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

const OTP_COOLDOWN_MS = 45 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const hashOtp = (email, otp) =>
  createHmac('sha256', process.env.JWT_ACCESS_SECRET).update(`${email.toLowerCase()}:${otp}`).digest('hex');

export async function sendPasswordOtp({ email }) {
  const otpTtlMinutes = Number(process.env.OTP_TTL_MINUTES ?? 10);
  const user = await User.findOne({ email, isActive: true, deletedAt: null });
  if (!user) {
    return { sent: true, expiresInMinutes: otpTtlMinutes, cooldownSeconds: Math.round(OTP_COOLDOWN_MS / 1000) };
  }

  const latest = await PasswordOtp.findOne({ user: user._id, usedAt: null }).sort({ createdAt: -1 });
  if (latest && latest.expiresAt > new Date()) {
    const elapsed = Date.now() - latest.createdAt.getTime();
    if (elapsed < OTP_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
      throw new ApiError(429, `Please wait ${waitSeconds}s before requesting another verification code.`);
    }
  }

  const otp = String(randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + otpTtlMinutes * 60 * 1000);

  await PasswordOtp.updateMany({ user: user._id, usedAt: null }, { usedAt: new Date() });
  const record = await PasswordOtp.create({
    user: user._id,
    email: user.email,
    otpHash: hashOtp(user.email, otp),
    expiresAt,
  });

  try {
    await sendPasswordOtpEmail({
      to: user.email,
      name: user.name,
      otp,
      expiresMinutes: otpTtlMinutes,
    });
  } catch (err) {
    record.usedAt = new Date();
    await record.save().catch(() => {});
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, 'Unable to send verification email right now. Please check SMTP settings and try again.');
  }

  return {
    sent: true,
    expiresInMinutes: otpTtlMinutes,
    cooldownSeconds: Math.round(OTP_COOLDOWN_MS / 1000),
  };
}

async function verifyOtpRecord(email, otp) {
  const record = await PasswordOtp.findOne({ email, usedAt: null }).sort({ createdAt: -1 });
  if (!record || record.expiresAt < new Date()) {
    throw new ApiError(400, 'Verification code has expired or is invalid. Please request a new OTP.');
  }
  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    record.usedAt = new Date();
    await record.save();
    throw new ApiError(429, 'Too many invalid OTP attempts. Please request a new verification code.');
  }

  const expected = Buffer.from(record.otpHash, 'hex');
  const actual = Buffer.from(hashOtp(email, otp), 'hex');
  const matches = expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!matches) {
    record.attempts += 1;
    if (record.attempts >= MAX_OTP_ATTEMPTS) record.usedAt = new Date();
    await record.save();
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - record.attempts);
    throw new ApiError(
      400,
      remaining > 0
        ? `Invalid verification code. ${remaining} attempt(s) remaining.`
        : 'Too many invalid OTP attempts. Please request a new verification code.',
    );
  }

  return record;
}

export async function verifyPasswordOtp({ email, otp }) {
  const record = await verifyOtpRecord(email, otp);
  if (!record.verifiedAt) {
    record.verifiedAt = new Date();
    await record.save();
  }
  return { email, verified: true };
}

export async function resetPasswordWithOtp({ email, otp, newPassword }) {
  const record = await verifyOtpRecord(email, otp);
  const user = await User.findOne({ _id: record.user, isActive: true, deletedAt: null });
  if (!user) {
    throw new ApiError(400, 'Account is unavailable or inactive.');
  }

  await User.updateOne({ _id: user._id }, { passwordHash: await hashPassword(newPassword) });
  record.verifiedAt = record.verifiedAt ?? new Date();
  record.usedAt = new Date();
  await record.save();
  await revokeAll(user._id);
  await sendPasswordUpdatedEmail({ to: user.email, name: user.name }).catch(() => {});

  return { email: user.email, updated: true };
}

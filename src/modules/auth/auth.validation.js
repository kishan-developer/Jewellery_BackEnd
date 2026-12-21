import { z } from 'zod';
import { password, profile } from '../users/user.validation.js';

const email = z.email().trim().toLowerCase();
const otp = z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits');

export const register = z.object({ ...profile, email, password });
export const login = z.object({ email, password: z.string().min(1).max(72) });
export const updateProfile = z.object(profile).partial();
export const changePassword = z.object({ currentPassword: z.string().min(1).max(72), newPassword: password });
export const updatePasswordWithCredentials = z.object({
  email,
  currentPassword: z.string().min(1).max(72),
  newPassword: password,
});
export const sendPasswordOtp = z.object({ email });
export const verifyPasswordOtp = z.object({ email, otp });
export const resetPasswordWithOtp = z.object({ email, otp, newPassword: password });

import { z } from 'zod';
import { password, profile } from '../users/user.validation.js';

const email = z.email().trim().toLowerCase();

export const register = z.object({ ...profile, email, password });
export const login = z.object({ email, password: z.string().min(1).max(72) });
export const updateProfile = z.object(profile).partial();
export const changePassword = z.object({ currentPassword: z.string().min(1).max(72), newPassword: password });
export const updatePasswordWithCredentials = z.object({
  email,
  currentPassword: z.string().min(1).max(72),
  newPassword: password,
});

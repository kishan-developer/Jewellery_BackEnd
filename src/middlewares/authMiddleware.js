import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../modules/users/user.model.js';
import { ApiError } from '../utils/ApiError.js';

export async function authenticate(req, res, next) {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
  } catch {
    throw new ApiError(401, 'Invalid or expired access token');
  }

  // Loaded with .lean() on every request for fast response while keeping revocation immediate.
  const user = await User.findOne({ _id: payload.sub, isActive: true, deletedAt: null })
    .select('name email phone role branch isActive')
    .populate({ path: 'role', select: 'name label permissions' })
    .lean();
  if (!user) throw new ApiError(401, 'Invalid or expired access token');
  req.user = user;
  next();
}

export const optionalAuth = (req, res, next) => (req.get('authorization') ? authenticate(req, res, next) : next());

import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { authLimiter, registerLimiter } from '../../middlewares/rateLimitMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import * as controller from './auth.controller.js';
import { changePassword, login, register, updatePasswordWithCredentials, updateProfile } from './auth.validation.js';

export const authRoutes = Router()
  .post('/register', registerLimiter, validate({ body: register }), controller.register)
  .post('/login', authLimiter, validate({ body: login }), controller.login)
  .post(
    '/update-password',
    authLimiter,
    validate({ body: updatePasswordWithCredentials }),
    controller.updatePasswordWithCredentials,
  )
  .post('/refresh', authLimiter, controller.refresh)
  .post('/logout', controller.logout)
  .get('/me', authenticate, controller.me)
  .patch('/me', authenticate, validate({ body: updateProfile }), controller.updateProfile)
  .post('/change-password', authenticate, authLimiter, validate({ body: changePassword }), controller.changePassword);

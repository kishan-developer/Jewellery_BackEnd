import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';
import { REVIEW_STATUSES } from './review.model.js';

export const productKeyParams = z.object({
  productKey: z.string().trim().min(1).max(160),
});

export const listProductReviewsQuery = pageQuery;

export const createReview = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5').max(5, 'Rating must be between 1 and 5'),
  title: z.string().trim().max(140).optional(),
  comment: z.string().trim().min(3, 'Please write at least 3 characters in your review').max(2000),
  reviewerName: z.string().trim().max(80).optional(),
  reviewerEmail: z.string().trim().email('Enter a valid email address').max(120).optional().or(z.literal('')),
});

export const listAdminReviews = pageQuery.extend({
  product: objectId.optional(),
  status: z.enum(REVIEW_STATUSES).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  q: z.string().trim().max(80).optional(),
});

export const updateReviewAdmin = z.object({
  status: z.enum(REVIEW_STATUSES).optional(),
  adminReply: z.string().trim().max(1000).optional(),
});

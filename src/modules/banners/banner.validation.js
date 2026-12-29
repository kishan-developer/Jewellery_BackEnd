import { z } from 'zod';
import { objectId } from '../../utils/schema.js';

const imageSrc = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine((v) => v.startsWith('/') || /^https?:\/\//i.test(v), 'Image must be a valid URL or relative path');

const safeHref = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine((v) => v.startsWith('/') || /^https?:\/\//i.test(v), 'Link must start with "/" or http(s)://');

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{3,8}$/, 'Color must be a valid hex code like #D4AF37');

const ctaOptionSchema = z.object({
  label: z.string().trim().min(1).max(60),
  href: safeHref,
});

const fields = {
  slot: z.enum(['hero', 'campaign']).optional(),
  eyebrow: z.string().trim().max(120).optional(),
  title: z.string().trim().max(160),
  text: z.string().trim().max(400).optional(),
  cta: z.string().trim().max(60).optional(),
  href: safeHref.optional(),
  ctas: z.array(ctaOptionSchema).max(3).optional(),
  showTextOverlay: z.boolean().optional(),
  textAlign: z.enum(['left', 'center', 'right']).optional(),
  fontStyle: z.enum(['sans', 'serif', 'display']).optional(),
  textColor: hexColor.optional(),
  buttonBgColor: hexColor.optional(),
  buttonTextColor: hexColor.optional(),
  image: imageSrc.nullable().optional(),
  mobileImage: imageSrc.nullable().optional(),
  background: z.string().trim().max(160).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
};

export const createBanner = z.object(fields);
export const updateBanner = z.object(fields).partial();
export const reorderBanners = z.object({ ids: z.array(objectId).min(1).max(50) });
export const listBannersQuery = z.object({ slot: z.enum(['hero', 'campaign']).optional() });

const slideInput = z.object({
  id: z.string().trim().max(100).optional(),
  slot: z.enum(['hero', 'campaign']).optional(),
  eyebrow: z.string().trim().max(120).optional().default(''),
  title: z.string().trim().max(160).optional().default(''),
  text: z.string().trim().max(400).optional().default(''),
  cta: z.string().trim().max(60).optional().default('Shop now'),
  href: safeHref.optional().default('/products'),
  ctas: z.array(ctaOptionSchema).max(3).optional(),
  showTextOverlay: z.boolean().optional().default(false),
  textAlign: z.enum(['left', 'center', 'right']).optional().default('center'),
  fontStyle: z.enum(['sans', 'serif', 'display']).optional().default('sans'),
  textColor: hexColor.optional().default('#FFFFFF'),
  buttonBgColor: hexColor.optional().default('#D4AF37'),
  buttonTextColor: hexColor.optional().default('#0A0A0A'),
  image: imageSrc.nullable().optional(),
  mobileImage: imageSrc.nullable().optional(),
  background: z.string().trim().max(160).optional().default('from-[#f3e7d3] via-[#ead9bb] to-[#d9c19a]'),
  active: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const syncBanners = z.object({
  slot: z.enum(['hero', 'campaign']).default('hero'),
  slides: z.array(slideInput).max(30),
});

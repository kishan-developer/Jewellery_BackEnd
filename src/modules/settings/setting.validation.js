import { z } from 'zod';

const navSubLinkSchema = z.object({
  id: z.string().trim().max(80).optional(),
  label: z.string().trim().min(1).max(80),
  href: z.string().trim().min(1).max(300),
});

const navFeaturedCardSchema = z.object({
  id: z.string().trim().max(80).optional(),
  title: z.string().trim().min(1).max(120),
  href: z.string().trim().min(1).max(300),
  image: z.string().trim().min(1).max(1000),
});

const navMenuItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(80),
  href: z.string().trim().min(1).max(300),
  enabled: z.boolean().default(true),
  styles: z.array(navSubLinkSchema).max(30).default([]),
  curated: z.array(navSubLinkSchema).max(20).default([]),
  featured: z.array(navFeaturedCardSchema).max(4).default([]),
});

export const updateNavigationMenu = z.object({
  items: z.array(navMenuItemSchema).min(1).max(30),
});

export const updateSettings = z
  .object({
    brandName: z.string().trim().min(2).max(120),
    tagline: z.string().trim().max(300),
    email: z.string().trim().refine((v) => !v || z.email().safeParse(v).success, 'Invalid email address'),
    phone: z.string().trim().max(24).refine((v) => !v || v.length >= 6, 'Phone must be at least 6 characters'),
    whatsapp: z.string().trim().max(24).refine((v) => !v || v.length >= 6, 'WhatsApp must be at least 6 characters'),
    city: z.string().trim().max(80).refine((v) => !v || v.length >= 2, 'City must be at least 2 characters'),
    address: z.string().trim().max(300),
    hours: z.string().trim().max(120),
    gmbMapUrl: z.string().trim().max(500),
    gmbEmbedUrl: z.string().trim().max(700),
    stateCode: z.string().trim().max(10),
    gstin: z.string().trim().max(30),
    bisRegistration: z.string().trim().max(40),
    invoicePrefix: z.string().trim().max(20).refine((v) => !v || v.length >= 2, 'Invoice prefix must be at least 2 characters'),
    defaultGoldGstPercent: z.number().min(0).max(28),
    makingGstPercent: z.number().min(0).max(28),
    lowStockThreshold: z.number().int().min(0).max(500),
    razorpayKeyId: z.string().trim().max(120),
    razorpayKeySecret: z.string().trim().max(160),
    homePage: z.record(z.string(), z.unknown()).nullable(),
    navigationMenu: z.array(navMenuItemSchema).max(30).nullable(),
  })
  .partial();

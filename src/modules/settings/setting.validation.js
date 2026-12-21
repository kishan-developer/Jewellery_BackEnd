import { z } from 'zod';

export const updateSettings = z
  .object({
    brandName: z.string().trim().min(2).max(120),
    tagline: z.string().trim().max(300),
    email: z.email(),
    phone: z.string().trim().min(6).max(24),
    whatsapp: z.string().trim().min(6).max(24),
    city: z.string().trim().min(2).max(80),
    stateCode: z.string().trim().max(10),
    gstin: z.string().trim().max(30),
    bisRegistration: z.string().trim().max(40),
    invoicePrefix: z.string().trim().min(2).max(20),
    defaultGoldGstPercent: z.number().min(0).max(28),
    makingGstPercent: z.number().min(0).max(28),
    lowStockThreshold: z.number().int().min(0).max(500),
    homePage: z.record(z.string(), z.unknown()).nullable(),
  })
  .partial();

import { z } from 'zod';
import { pageQuery } from '../../utils/schema.js';
import { GOLD_CARATS, RATE_METALS, RATE_UNITS } from './metalRate.constants.js';

const metal = z.enum(RATE_METALS);

const otherMetalRateSchema = z.object({
  id: z.string().trim().max(80).optional(),
  category: z.enum(['diamond', 'silver', 'stone', 'platinum', 'custom']),
  name: z.string().trim().min(1).max(80),
  unit: z.enum(RATE_UNITS).default('per_gram'),
  rate: z.number().positive(),
});

export const setRate = z.object({
  metal,
  carat: z.number().int().refine((v) => GOLD_CARATS.includes(v), 'Invalid gold carat').optional(),
  label: z.string().trim().max(80).optional(),
  unit: z.enum(RATE_UNITS).optional(),
  ratePerGram: z.number().positive(),
  effectiveFrom: z.coerce.date().optional(),
  note: z.string().trim().max(200).optional(),
});

export const setCaratRates = z.object({
  gold24kPer10g: z.number().positive(),
  gold18kPer10g: z.number().positive(),
  gold14kPer10g: z.number().positive(),
  otherMetals: z.array(otherMetalRateSchema).max(30).optional(),
  effectiveFrom: z.coerce.date().optional(),
  note: z.string().trim().max(200).optional(),
});

export const previewRepricingQuery = z.object({
  gold24kPer10g: z.coerce.number().positive(),
  gold18kPer10g: z.coerce.number().positive(),
  gold14kPer10g: z.coerce.number().positive(),
});

export const history = pageQuery.extend({
  metal: metal.optional(),
  carat: z.coerce.number().int().optional(),
});

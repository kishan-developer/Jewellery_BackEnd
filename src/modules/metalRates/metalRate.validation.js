import { z } from 'zod';
import { pageQuery } from '../../utils/schema.js';
import { GOLD_CARATS, METALS } from './metalRate.constants.js';

const metal = z.enum(METALS);

export const setRate = z.object({
  metal,
  carat: z.number().int().refine((v) => GOLD_CARATS.includes(v), 'Invalid gold carat').optional(),
  ratePerGram: z.number().positive(),
  effectiveFrom: z.coerce.date().optional(),
  note: z.string().trim().max(200).optional(),
});

export const setCaratRates = z.object({
  gold24kPer10g: z.number().positive(),
  gold18kPer10g: z.number().positive(),
  gold14kPer10g: z.number().positive(),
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

import { z } from 'zod';
import { pageQuery } from '../../utils/schema.js';

export const listNotificationsQuery = pageQuery.extend({
  unreadOnly: z.enum(['true', 'false']).optional(),
  category: z.enum(['Inventory', 'Rates', 'Sales', 'Workshop', 'Finance', 'System']).optional(),
});

export const toggleReadBody = z.object({ unread: z.boolean() });

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ok, okList, parsePagination } from '../../lib/response.js';
import { requireAuth, requireGlobalRole } from '../../middleware/auth.js';
import { sendSmsNotification } from './notifications.service.js';

export const notificationsRouter = Router();

const testNotificationSchema = z.object({
  recipient: z.string().trim().min(5),
  message: z.string().trim().min(3).default('Pharma Map demo notification test'),
  template: z.string().trim().default('demo_test'),
});

notificationsRouter.get('/', requireAuth, requireGlobalRole(['admin']), async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const [items, total] = await Promise.all([
      prisma.notification.findMany({
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count(),
    ]);
    okList(res, items, { page, pageSize, total });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post(
  '/test',
  requireAuth,
  requireGlobalRole(['admin']),
  async (req, res, next) => {
    try {
      const input = testNotificationSchema.parse(req.body);
      const record = await sendSmsNotification({
        recipient: input.recipient,
        template: input.template,
        message: input.message,
        metadata: { triggeredBy: req.user!.id },
      });
      ok(res, record, 201);
    } catch (err) {
      next(err);
    }
  },
);

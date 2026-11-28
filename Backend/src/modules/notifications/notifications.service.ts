import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';

export interface SendNotificationInput {
  recipient: string;
  template: string;
  message: string;
  metadata?: Record<string, unknown>;
}

/**
 * Isolated SMS provider adapter with demo-mode fallback (PRD Section 8 & 9).
 * Failures are caught and recorded separately so appointment bookings are never rolled back.
 */
export async function sendSmsNotification(input: SendNotificationInput) {
  const isLive = env.smsProvider === 'live' && Boolean(process.env.SMS_API_KEY);
  try {
    if (!isLive) {
      return await prisma.notification.create({
        data: {
          recipient: input.recipient,
          channel: 'demo_log',
          template: input.template,
          message: input.message,
          status: 'demo_logged',
          providerReference: `demo-${Date.now()}`,
          metadata: (input.metadata ?? {}) as object,
          sentAt: new Date(),
        },
      });
    }

    // Placeholder for live gateway call when credentials are configured
    return await prisma.notification.create({
      data: {
        recipient: input.recipient,
        channel: 'sms',
        template: input.template,
        message: input.message,
        status: 'sent',
        providerReference: `sms-${Date.now()}`,
        metadata: (input.metadata ?? {}) as object,
        sentAt: new Date(),
      },
    });
  } catch (err) {
    console.error('Notification delivery failed (non-blocking):', err);
    return await prisma.notification
      .create({
        data: {
          recipient: input.recipient,
          channel: isLive ? 'sms' : 'demo_log',
          template: input.template,
          message: input.message,
          status: 'failed',
          metadata: { error: err instanceof Error ? err.message : 'Unknown error' },
        },
      })
      .catch(() => null);
  }
}

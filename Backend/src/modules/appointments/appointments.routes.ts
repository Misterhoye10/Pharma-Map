import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ok, okList, parsePagination } from '../../lib/response.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { requireAuth, resolveAuthorizedFacility } from '../../middleware/auth.js';
import { sendSmsNotification } from '../notifications/notifications.service.js';

export const appointmentsRouter = Router();

const createSlotSchema = z.object({
  facilityId: z.string().min(1).optional(),
  providerId: z.string().min(1).optional(),
  service: z.string().trim().min(2),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  capacity: z.number().int().positive().max(100).default(1),
});

const createBookingSchema = z.object({
  slotId: z.string().min(1),
  patientName: z.string().trim().min(2),
  patientPhone: z.string().trim().min(5),
});

const updateAppointmentStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'cancelled', 'completed', 'no_show']),
});

// Publicly browsable available slots
appointmentsRouter.get('/appointment-slots', async (req, res, next) => {
  try {
    const facilityId =
      typeof req.query.facilityId === 'string' ? req.query.facilityId.trim() : undefined;
    const now = new Date();

    const slots = await prisma.appointmentSlot.findMany({
      where: {
        ...(facilityId ? { facilityId } : {}),
        status: 'open',
        endsAt: { gte: now },
        facility: { verificationStatus: 'verified' },
      },
      include: {
        facility: { select: { id: true, name: true, timezone: true } },
        provider: { select: { id: true, name: true } },
        appointments: {
          where: { status: { in: ['pending', 'confirmed'] } },
          select: { id: true },
        },
      },
      orderBy: { startsAt: 'asc' },
    });

    ok(
      res,
      slots.map((s) => ({
        id: s.id,
        facilityId: s.facilityId,
        facilityName: s.facility.name,
        facilityTimezone: s.facility.timezone,
        providerId: s.providerId,
        providerName: s.provider.name,
        service: s.service,
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
        capacity: s.capacity,
        remaining: Math.max(0, s.capacity - s.appointments.length),
        status: s.status,
      })),
    );
  } catch (err) {
    next(err);
  }
});

appointmentsRouter.post('/appointment-slots', requireAuth, async (req, res, next) => {
  try {
    const input = createSlotSchema.parse(req.body);
    const facilityId = resolveAuthorizedFacility(req, input.facilityId, [
      'admin',
      'facility_manager',
      'provider',
    ]);

    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (endsAt <= startsAt) {
      throw new ValidationError('endsAt must be after startsAt', {
        endsAt: 'End time must be later than start time',
      });
    }

    const slot = await prisma.appointmentSlot.create({
      data: {
        facilityId,
        providerId: input.providerId ?? req.user!.id,
        service: input.service,
        startsAt,
        endsAt,
        capacity: input.capacity,
      },
    });

    ok(
      res,
      {
        ...slot,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        remaining: slot.capacity,
      },
      201,
    );
  } catch (err) {
    next(err);
  }
});

// Public booking without login — atomic capacity check prevents double booking (PRD Section 8).
appointmentsRouter.post('/appointments', async (req, res, next) => {
  try {
    const input = createBookingSchema.parse(req.body);

    const booking = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "AppointmentSlot" WHERE id = ${input.slotId} FOR UPDATE`;

      const slot = await tx.appointmentSlot.findUnique({
        where: { id: input.slotId },
        include: { facility: { select: { name: true, timezone: true } } },
      });
      if (!slot || slot.status !== 'open') {
        throw new NotFoundError('Appointment slot is unavailable');
      }

      const activeCount = await tx.appointment.count({
        where: {
          slotId: slot.id,
          status: { in: ['pending', 'confirmed'] },
        },
      });

      if (activeCount >= slot.capacity) {
        throw new ConflictError('This appointment slot is already fully booked');
      }

      const bookingReference = `PM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const created = await tx.appointment.create({
        data: {
          slotId: slot.id,
          patientName: input.patientName,
          patientPhone: input.patientPhone,
          status: 'confirmed',
          bookingReference,
        },
      });

      return { created, slot };
    });

    // Non-blocking notification adapter: SMS failures never roll back a valid booking.
    await sendSmsNotification({
      recipient: input.patientPhone,
      template: 'appointment_confirmation',
      message: `Pharma Map: Appointment ${booking.created.bookingReference} confirmed at ${booking.slot.facility.name} (${booking.slot.startsAt.toISOString()}).`,
      metadata: { appointmentId: booking.created.id, slotId: booking.slot.id },
    });

    ok(
      res,
      {
        id: booking.created.id,
        slotId: booking.created.slotId,
        reference: booking.created.bookingReference,
        status: booking.created.status,
        createdAt: booking.created.createdAt.toISOString(),
      },
      201,
    );
  } catch (err) {
    next(err);
  }
});

appointmentsRouter.get('/appointments', requireAuth, async (req, res, next) => {
  try {
    const facilityId = resolveAuthorizedFacility(
      req,
      typeof req.query.facilityId === 'string' ? req.query.facilityId : undefined,
    );
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);

    const dateFilter =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? {
            startsAt: {
              gte: new Date(`${req.query.date}T00:00:00.000Z`),
              lt: new Date(`${req.query.date}T23:59:59.999Z`),
            },
          }
        : {};

    const where = {
      slot: {
        facilityId,
        ...dateFilter,
      },
    };

    const [items, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: {
          slot: {
            select: {
              service: true,
              startsAt: true,
              endsAt: true,
              provider: { select: { id: true, name: true } },
            },
          },
        },
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.appointment.count({ where }),
    ]);

    okList(
      res,
      items.map((a) => ({
        id: a.id,
        slotId: a.slotId,
        patientName: a.patientName,
        patientPhone: a.patientPhone,
        status: a.status,
        bookingReference: a.bookingReference,
        service: a.slot.service,
        providerName: a.slot.provider.name,
        startsAt: a.slot.startsAt.toISOString(),
        endsAt: a.slot.endsAt.toISOString(),
        createdAt: a.createdAt.toISOString(),
      })),
      { page, pageSize, total },
    );
  } catch (err) {
    next(err);
  }
});

appointmentsRouter.patch('/appointments/:id/status', requireAuth, async (req, res, next) => {
  try {
    const input = updateAppointmentStatusSchema.parse(req.body);
    const existing = await prisma.appointment.findUnique({
      where: { id: req.params.id },
      include: { slot: { select: { facilityId: true } } },
    });
    if (!existing) throw new NotFoundError('Appointment not found');

    resolveAuthorizedFacility(req, existing.slot.facilityId, [
      'admin',
      'facility_manager',
      'provider',
    ]);

    const updated = await prisma.$transaction(async (tx) => {
      const appt = await tx.appointment.update({
        where: { id: existing.id },
        data: { status: input.status },
      });

      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          facilityId: existing.slot.facilityId,
          action: `appointment.status.${input.status}`,
          entity: 'Appointment',
          entityId: existing.id,
        },
      });

      return appt;
    });

    ok(res, {
      id: updated.id,
      slotId: updated.slotId,
      status: updated.status,
      bookingReference: updated.bookingReference,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

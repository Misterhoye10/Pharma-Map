import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { FacilityRole, GlobalRole } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { ForbiddenError, UnauthorizedError, ValidationError } from '../lib/errors.js';

export interface AuthFacilityMembership {
  facilityId: string;
  name: string;
  role: FacilityRole;
}

export interface AuthUserContext {
  id: string;
  name: string;
  email: string;
  globalRole: GlobalRole;
  facilities: AuthFacilityMembership[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserContext;
    }
  }
}

interface JwtPayload {
  sub: string;
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = header.slice(7).trim();
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        memberships: {
          where: { status: 'active' },
          include: { facility: { select: { id: true, name: true } } },
        },
      },
    });

    if (!user || user.status !== 'active') {
      throw new UnauthorizedError('User account is inactive or missing');
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      globalRole: user.globalRole,
      facilities: user.memberships.map((m) => ({
        facilityId: m.facilityId,
        name: m.facility.name,
        role: m.role,
      })),
    };
    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Invalid or expired token'));
  }
}

export function requireGlobalRole(roles: GlobalRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!roles.includes(req.user.globalRole)) {
      next(new ForbiddenError('Global role is not permitted for this operation'));
      return;
    }
    next();
  };
}

/**
 * Resolves the facilityId from request (query/body/params) or defaults to the user's sole facility,
 * and strictly verifies active FacilityMember access + role (PRD Section 11).
 */
export function resolveAuthorizedFacility(
  req: Request,
  explicitFacilityId: string | undefined,
  allowedRoles?: FacilityRole[],
): string {
  const user = req.user;
  if (!user) throw new UnauthorizedError();

  let targetFacilityId = explicitFacilityId;
  if (!targetFacilityId) {
    if (user.facilities.length === 1) {
      targetFacilityId = user.facilities[0].facilityId;
    } else if (user.facilities.length === 0 && user.globalRole !== 'admin') {
      throw new ForbiddenError('User is not a member of any facility');
    } else {
      throw new ValidationError('facilityId is required', {
        facilityId: 'Select a facility for this operation',
      });
    }
  }

  if (user.globalRole === 'admin') {
    return targetFacilityId;
  }

  const membership = user.facilities.find((f) => f.facilityId === targetFacilityId);
  if (!membership) {
    throw new ForbiddenError('You do not belong to the requested facility');
  }

  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    throw new ForbiddenError(`Role '${membership.role}' is not permitted for this action`);
  }

  return targetFacilityId;
}

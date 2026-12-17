import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../config/database";

export interface AuthPayload {
  userId: string;
  organizationId: string;
  role: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthPayload;
}

const ALLOWED_ROLES = ["CUSTOMER", "AGENT", "ADMIN"];

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication token is required.",
    });
    return;
  }

  const token = header.slice(7).trim();

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Authentication token is required.",
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;

    if (
      typeof decoded.sub !== "string" ||
      typeof decoded.organizationId !== "string" ||
      typeof decoded.role !== "string" ||
      !ALLOWED_ROLES.includes(decoded.role)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
      return;
    }

    const user = await prisma.user.findFirst({
      where: {
        id: decoded.sub,
        organizationId: decoded.organizationId,
      },
      select: {
        id: true,
        organizationId: true,
        role: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      res.status(401).json({
        success: false,
        message: "Account is inactive or no longer exists. Please sign in again.",
      });
      return;
    }

    if (user.role !== decoded.role) {
      res.status(401).json({
        success: false,
        message: "Authentication permissions have changed. Please sign in again.",
      });
      return;
    }

    (req as AuthenticatedRequest).auth = {
      userId: user.id,
      organizationId: user.organizationId,
      role: user.role,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError ||
        error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token.",
      });
      return;
    }

    console.error("Authentication middleware error:", error);
    res.status(500).json({
      success: false,
      message: "Authentication service temporarily unavailable.",
    });
  }
}

export function authorize(...allowedRoles: string[]) {
  return (
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    const auth = (req as AuthenticatedRequest).auth;

    if (!auth || !allowedRoles.includes(auth.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
      return;
    }

    next();
  };
}
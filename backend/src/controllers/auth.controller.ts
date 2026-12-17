import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database";
import { env } from "../config/env";
import {
  loginUser,
  registerUser,
} from "../services/auth.service";
import { AuthenticatedRequest } from "../middleware/auth.middleware";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  organizationName: z.string().trim().min(2).max(150),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function register(
  req: Request,
  res: Response
) {
  try {
    const data = registerSchema.parse(req.body);
    const result = await registerUser(data);

    res.status(201).json({
      success: true,
      message: "Account registered successfully.",
      data: result,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: "Invalid registration details.",
        errors: error.issues,
      });
      return;
    }

    if (
      error instanceof Error &&
      error.message === "EMAIL_ALREADY_REGISTERED"
    ) {
      res.status(409).json({
        success: false,
        message: "This email is already registered.",
      });
      return;
    }

    console.error("Registration error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to register account.",
    });
  }
}

export async function login(
  req: Request,
  res: Response
) {
  try {
    const data = loginSchema.parse(req.body);
    const result = await loginUser(data);

    res.status(200).json({
      success: true,
      message: "Login successful.",
      data: result,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: "Invalid login details.",
        errors: error.issues,
      });
      return;
    }

    if (
      error instanceof Error &&
      error.message === "INVALID_CREDENTIALS"
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
      return;
    }

    console.error("Login error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to login.",
    });
  }
}

export async function getMe(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth;

    if (!auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const user = await prisma.user.findFirst({
      where: {
        id: auth.userId,
        organizationId: auth.organizationId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        organizationId: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found.",
      });
      return;
    }

    res.json({
      success: true,
      data: { user },
    });
  } catch (error) {
    console.error("Get user error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve user.",
    });
  }
}

export async function adminCheck(
  _req: Request,
  res: Response
) {
  res.json({
    success: true,
    message: "Admin authorization successful.",
  });
}
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { z } from "zod";
import { AuthService } from "./auth.service";
import { Roles } from "./decorators/roles.decorator";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { RolesGuard } from "./guards/roles.guard";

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

type AuthRequest = Request & {
  user: { userId: string; organizationId: string; role: string };
};

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register")
  async register(@Body() body: unknown) {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        success: false,
        message: "Invalid registration details.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    return {
      success: true,
      message: "Account registered successfully.",
      data: await this.auth.register(parsed.data),
    };
  }

  @Post("login")
  async login(@Body() body: unknown) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        success: false,
        message: "Invalid login details.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    return {
      success: true,
      message: "Login successful.",
      data: await this.auth.login(parsed.data),
    };
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  async getMe(@Req() req: AuthRequest) {
    return {
      success: true,
      data: { user: await this.auth.getMe(req.user) },
    };
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @Get("admin")
  adminCheck() {
    return {
      success: true,
      message: "Admin authorization successful.",
    };
  }
}
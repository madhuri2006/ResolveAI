import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { z } from "zod";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";
import { AdminService } from "./admin.service";
import { PrismaService } from "../prisma/prisma.service";
import { AiService } from "../tickets/ai.service";

type AuthRequest = Request & {
  user: { userId: string; organizationId: string; role: string };
};

@Controller("admin")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  @Get("dashboard")
  async dashboard(@Req() req: AuthRequest) {
    return { success: true, data: await this.admin.dashboard(req.user) };
  }

  @Get("users")
  async users(@Req() req: AuthRequest, @Query() query: any) {
    const users = await this.admin.users(req.user, query);
    return { success: true, data: { users } };
  }

  @Post("agents")
  async createAgent(@Req() req: AuthRequest, @Body() body: any) {
    const user = await this.admin.createAgent(req.user, body);
    return {
      success: true,
      message: "Agent created successfully.",
      data: { user },
    };
  }

  @Patch("users/:id/status")
  async updateUser(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const parsed = z.object({ isActive: z.boolean() }).safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("isActive must be true or false.");
    }

    const user = await this.admin.updateUserStatus(req.user, id, parsed.data.isActive);
    return {
      success: true,
      message: parsed.data.isActive ? "Account activated." : "Account deactivated.",
      data: { user },
    };
  }

  @Get("analytics")
  async analytics(@Req() req: AuthRequest) {
    return { success: true, data: await this.admin.analytics(req.user) };
  }

  @Patch("tickets/:id/assign")
  async assign(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const parsed = z.object({ agentId: z.string().min(1) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException("A valid agentId is required.");

    const ticket = await this.admin.assignTicket(req.user, id, parsed.data.agentId);
    return {
      success: true,
      message: "Ticket assigned successfully.",
      data: { ticket },
    };
  }

  @Post("ai/retry-failed")
  async retryFailedAI(@Req() req: AuthRequest, @Body() body: any) {
    const requestedLimit = Number(body?.limit ?? 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(10, Math.max(1, Math.floor(requestedLimit)))
      : 10;

    const tickets = await this.prisma.ticket.findMany({
      where: {
        organizationId: req.user.organizationId,
        OR: [
          { aiStatus: "FAILED" },
          { aiStatus: "PENDING" },
          { category: null },
        ],
      },
      select: {
        id: true,
        title: true,
        description: true,
      },
      orderBy: { createdAt: "asc" },
      take: limit,
    });

    let completed = 0;
    let failed = 0;

    for (const ticket of tickets) {
      try {
        const result = await this.ai.analyzeTicket(ticket);

        if (result?.aiStatus === "COMPLETED") {
          completed++;
        } else {
          failed++;
        }
      } catch (error) {
        failed++;
        console.error("AI retry failed for ticket:", ticket.id, error);
      }
    }

    return {
      success: true,
      message: "AI retry batch finished.",
      data: {
        attempted: tickets.length,
        completed,
        failed,
      },
    };
  }

  @Get("agents/workload")
  async workload(@Req() req: AuthRequest) {
    return { success: true, data: await this.admin.workload(req.user) };
  }
}
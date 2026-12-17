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
import { TicketsService } from "./tickets.service";
import { MessagesService } from "./messages.service";
import { AiService } from "./ai.service";

type AuthRequest = Request & {
  user: { userId: string; organizationId: string; role: string };
};

const createSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(10000),
});

const statusSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
});

@Controller("tickets")
@UseGuards(JwtAuthGuard)
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly messages: MessagesService,
    private readonly ai: AiService,
  ) {}

  @Post()
  async create(@Req() req: AuthRequest, @Body() body: unknown) {
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid ticket details.");

    const ticket = await this.tickets.create(req.user, parsed.data);
    return {
      success: true,
      message: "Ticket created successfully.",
      data: { ticket },
    };
  }

  @Get()
  async findAll(@Req() req: AuthRequest) {
    const tickets = await this.tickets.findAll(req.user);
    return { success: true, data: { tickets } };
  }

  @Get("agent/stats")
  @UseGuards(RolesGuard)
  @Roles("AGENT", "ADMIN")
  async agentStats(@Req() req: AuthRequest) {
    const stats = await this.tickets.agentStats(req.user);
    return { success: true, data: { stats } };
  }

  @Get("agent")
  @UseGuards(RolesGuard)
  @Roles("AGENT", "ADMIN")
  async agentTickets(@Req() req: AuthRequest, @Query() query: any) {
    const result = await this.tickets.agentTickets(req.user, query);
    return {
      success: true,
      data: result,
    };
  }

  @Post(":id/ai/retry")
  @UseGuards(RolesGuard)
  @Roles("AGENT", "ADMIN")
  async retryAI(@Param("id") id: string, @Req() req: AuthRequest) {
    const ticket = await this.tickets.findOne(id, req.user);
    const updatedTicket = await this.ai.analyzeTicket({
      id: ticket.id,
      title: ticket.title,
      description: ticket.description,
    });

    return {
      success: updatedTicket?.aiStatus === "COMPLETED",
      message: updatedTicket?.aiStatus === "COMPLETED"
        ? "AI classification completed."
        : "AI classification failed. Check Gemini configuration.",
      data: { ticket: updatedTicket },
    };
  }


  @Get(":id/messages")
  async getMessages(@Param("id") id: string, @Req() req: AuthRequest) {
    const messages = await this.messages.findMessages(id, req.user);
    return { success: true, data: { messages } };
  }

  @Post(":id/messages")
  async sendMessage(
    @Param("id") id: string,
    @Req() req: AuthRequest,
    @Body() body: any,
  ) {
    if (typeof body?.content !== "string" || !body.content.trim()) {
      throw new BadRequestException("Message content is required.");
    }

    const message = await this.messages.createMessage(
      id,
      req.user,
      body.content,
    );

    return {
      success: true,
      message: "Message sent successfully.",
      data: { message },
    };
  }

  @Post(":id/ai-reply")
  @UseGuards(RolesGuard)
  @Roles("AGENT", "ADMIN")
  async generateAiReply(
    @Param("id") id: string,
    @Req() req: AuthRequest,
    @Body() body: any,
  ) {
    const ticket = await this.tickets.findOne(id, req.user);

    const reply = await this.ai.generateReply(
      ticket.id,
      req.user.organizationId,
      typeof body?.tone === "string" ? body.tone : "professional",
    );

    return {
      success: true,
      data: { reply },
    };
  }
  @Get(":id")
  async findOne(@Param("id") id: string, @Req() req: AuthRequest) {
    const ticket = await this.tickets.findOne(id, req.user);
    return { success: true, data: { ticket } };
  }

  @Patch(":id/status")
  @UseGuards(RolesGuard)
  @Roles("AGENT", "ADMIN")
  async updateStatus(
    @Param("id") id: string,
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid ticket status.");

    const ticket = await this.tickets.updateStatus(id, req.user, parsed.data.status);
    return {
      success: true,
      message: "Ticket status updated successfully.",
      data: { ticket },
    };
  }
}
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AiService } from "./ai.service";

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  async create(auth: any, data: { title: string; description: string }) {
    if (auth.role !== "CUSTOMER") {
      throw new ForbiddenException("Only customers can create tickets.");
    }

    const policy = await this.prisma.slaPolicy.findUnique({
      where: {
        organizationId_priority: {
          organizationId: auth.organizationId,
          priority: "MEDIUM",
        },
      },
    });

    const now = new Date();
    const responseMinutes = policy?.responseMinutes ?? 480;
    const resolutionMinutes = policy?.resolutionMinutes ?? 1440;

    const ticket = await this.prisma.ticket.create({
      data: {
        title: data.title.trim(),
        description: data.description.trim(),
        organizationId: auth.organizationId,
        customerId: auth.userId,
        responseDueAt: new Date(now.getTime() + responseMinutes * 60000),
        resolutionDueAt: new Date(now.getTime() + resolutionMinutes * 60000),
      },
    });

    void this.ai.analyzeTicket(ticket).catch((error) => {
      console.error("Background ticket analysis error:", error);
    });
    return ticket;
  }

  async findAll(auth: any) {
    return this.prisma.ticket.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(auth.role === "CUSTOMER" ? { customerId: auth.userId } : {}),
      },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        assignedAgent: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string, auth: any) {
    const ticket = await this.prisma.ticket.findFirst({
      where: {
        id,
        organizationId: auth.organizationId,
        ...(auth.role === "CUSTOMER" ? { customerId: auth.userId } : {}),
      },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        assignedAgent: { select: { id: true, name: true, email: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
    });

    if (!ticket) throw new NotFoundException("Ticket not found.");
    void this.ai.analyzeTicket(ticket).catch((error) => {
      console.error("Background ticket analysis error:", error);
    });
    return ticket;
  }

  async updateStatus(id: string, auth: any, status: string) {
    const allowed = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
    if (!allowed.includes(status)) {
      throw new BadRequestException("Invalid ticket status.");
    }

    if (!["AGENT", "ADMIN"].includes(auth.role)) {
      throw new ForbiddenException("Only agents and admins can update ticket status.");
    }

    const ticket = await this.prisma.ticket.findFirst({
      where: { id, organizationId: auth.organizationId },
    });

    if (!ticket) throw new NotFoundException("Ticket not found.");

    const resolving = status === "RESOLVED";

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        status: status,
        resolvedAt: resolving ? new Date() : null,
        resolvedById: resolving ? auth.userId : null,
      },
      include: {
        assignedAgent: { select: { id: true, name: true, email: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
    });

    return updated;
  }

  async agentTickets(auth: any, query: any) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));

    const where: Prisma.TicketWhereInput = {
      organizationId: auth.organizationId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.department ? { department: query.department } : {}),
      ...(query.sentiment ? { sentiment: query.sentiment } : {}),
      ...(query.search ? {
        OR: [
          { title: { contains: String(query.search), mode: "insensitive" } },
          { description: { contains: String(query.search), mode: "insensitive" } },
        ],
      } : {}),
    };

    const [tickets, total] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, email: true } },
          assignedAgent: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.ticket.count({ where }),
    ]);

    return {
      tickets,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async agentStats(auth: any) {
    const organizationId = auth.organizationId;
    const [
      total, open, inProgress, resolved, closed, high, critical,
    ] = await Promise.all([
      this.prisma.ticket.count({ where: { organizationId } }),
      this.prisma.ticket.count({ where: { organizationId, status: "OPEN" } }),
      this.prisma.ticket.count({ where: { organizationId, status: "IN_PROGRESS" } }),
      this.prisma.ticket.count({ where: { organizationId, status: "RESOLVED" } }),
      this.prisma.ticket.count({ where: { organizationId, status: "CLOSED" } }),
      this.prisma.ticket.count({ where: { organizationId, priority: "HIGH" } }),
      this.prisma.ticket.count({ where: { organizationId, priority: "CRITICAL" } }),
    ]);

    return {
      total,
      byStatus: { open, inProgress, resolved, closed },
      byPriority: { high, critical },
    };
  }
}
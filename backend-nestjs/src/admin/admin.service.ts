import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import * as bcrypt from "bcryptjs";

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(auth: any) {
    const org = auth.organizationId;
    const [
      organization, totalUsers, customers, agents, totalTickets,
      open, inProgress, resolved, closed, active,
    ] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: org },
        select: { id: true, name: true, createdAt: true },
      }),
      this.prisma.user.count({ where: { organizationId: org } }),
      this.prisma.user.count({ where: { organizationId: org, role: "CUSTOMER" } }),
      this.prisma.user.count({ where: { organizationId: org, role: "AGENT" } }),
      this.prisma.ticket.count({ where: { organizationId: org } }),
      this.prisma.ticket.count({ where: { organizationId: org, status: "OPEN" } }),
      this.prisma.ticket.count({ where: { organizationId: org, status: "IN_PROGRESS" } }),
      this.prisma.ticket.count({ where: { organizationId: org, status: "RESOLVED" } }),
      this.prisma.ticket.count({ where: { organizationId: org, status: "CLOSED" } }),
      this.prisma.user.count({ where: { organizationId: org, isActive: true } }),
    ]);

    return {
      organization,
      users: { total: totalUsers, customers, agents, active },
      tickets: { total: totalTickets, open, inProgress, resolved, closed },
    };
  }

  async users(auth: any, query: any) {
    const role = typeof query.role === "string" ? query.role.toUpperCase() : undefined;
    const search = typeof query.search === "string" ? query.search.trim() : "";

    if (role && !["CUSTOMER", "AGENT", "ADMIN"].includes(role)) {
      throw new BadRequestException("Invalid role filter.");
    }

    return this.prisma.user.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(role ? { role } : {}),
        ...(search ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        } : {}),
      },
      select: {
        id: true, name: true, email: true, role: true,
        isActive: true, createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async createAgent(auth: any, data: any) {
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const email = typeof data.email === "string" ? data.email.toLowerCase().trim() : "";
    const password = typeof data.password === "string" ? data.password : "";

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
      throw new BadRequestException(
        "Provide a valid name, email, and password of at least 12 characters.",
      );
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException("This email is already registered.");

    const agent = await this.prisma.user.create({
      data: {
        name,
        email,
        password: await bcrypt.hash(password, 12),
        role: "AGENT",
        organizationId: auth.organizationId,
      },
      select: {
        id: true, name: true, email: true, role: true,
        isActive: true, createdAt: true,
      },
    });

    return agent;
  }

  async updateUserStatus(auth: any, userId: string, isActive: boolean) {
    if (typeof isActive !== "boolean") {
      throw new BadRequestException("isActive must be true or false.");
    }

    if (userId === auth.userId) {
      throw new BadRequestException("You cannot deactivate your own account.");
    }

    const target = await this.prisma.user.findFirst({
      where: { id: userId, organizationId: auth.organizationId },
    });

    if (!target) throw new NotFoundException("User not found in your organization.");
    if (target.role === "ADMIN") {
      throw new ForbiddenException("Admin accounts cannot be changed here.");
    }

    return this.prisma.user.update({
      where: { id: target.id },
      data: { isActive },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
  }

  async assignTicket(auth: any, ticketId: string, agentId: string) {
    if (typeof agentId !== "string" || !agentId.trim()) {
      throw new BadRequestException("A valid agentId is required.");
    }

    const [ticket, agent] = await Promise.all([
      this.prisma.ticket.findFirst({
        where: { id: ticketId, organizationId: auth.organizationId },
      }),
      this.prisma.user.findFirst({
        where: {
          id: agentId,
          organizationId: auth.organizationId,
          role: "AGENT",
          isActive: true,
        },
        select: { id: true },
      }),
    ]);

    if (!ticket) throw new NotFoundException("Ticket not found.");
    if (!agent) throw new NotFoundException("Active support agent not found in your organization.");

    return this.prisma.ticket.update({
      where: { id: ticketId },
      data: { assignedAgentId: agent.id },
      include: {
        assignedAgent: { select: { id: true, name: true, email: true } },
        customer: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async workload(auth: any) {
    const agents = await this.prisma.user.findMany({
      where: { organizationId: auth.organizationId, role: "AGENT" },
      select: {
        id: true, name: true, email: true, isActive: true, createdAt: true,
      },
      orderBy: { name: "asc" },
    });

    const ids = agents.map((agent) => agent.id);
    const tickets = ids.length ? await this.prisma.ticket.findMany({
      where: {
        organizationId: auth.organizationId,
        OR: [
          { assignedAgentId: { in: ids } },
          { resolvedById: { in: ids } },
        ],
      },
      select: { assignedAgentId: true, resolvedById: true, status: true },
    }) : [];

    const workload = agents.map((agent) => {
      const assigned = tickets.filter((t) => t.assignedAgentId === agent.id);
      const openTickets = assigned.filter((t) => t.status === "OPEN").length;
      const inProgressTickets = assigned.filter((t) => t.status === "IN_PROGRESS").length;
      const resolvedAssignedTickets = assigned.filter((t) => t.status === "RESOLVED").length;
      const closedAssignedTickets = assigned.filter((t) => t.status === "CLOSED").length;

      return {
        ...agent,
        assignedTickets: assigned.length,
        openTickets,
        inProgressTickets,
        pendingTickets: openTickets + inProgressTickets,
        resolvedAssignedTickets,
        closedAssignedTickets,
        resolvedByAgent: tickets.filter((t) => t.resolvedById === agent.id).length,
        resolutionRate: assigned.length
          ? Math.round(resolvedAssignedTickets / assigned.length * 100)
          : 0,
      };
    });

    return {
      agents: workload,
      summary: {
        totalAgents: agents.length,
        activeAgents: agents.filter((a) => a.isActive).length,
        inactiveAgents: agents.filter((a) => !a.isActive).length,
        totalPending: workload.reduce((sum, a) => sum + a.pendingTickets, 0),
        totalAssigned: workload.reduce((sum, a) => sum + a.assignedTickets, 0),
      },
    };
  }

  async analytics(auth: any) {
    const tickets = await this.prisma.ticket.findMany({
      where: { organizationId: auth.organizationId },
      select: {
        id: true, status: true, priority: true, category: true,
        createdAt: true, resolvedAt: true,
        assignedAgent: { select: { id: true, name: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    const status: Record<string, number> = {};
    const priority: Record<string, number> = {};
    const categories: Record<string, number> = {};
    const daily: Record<string, number> = {};
    const agents: Record<string, any> = {};
    let resolutionMs = 0;
    let resolvedCount = 0;

    for (const ticket of tickets) {
      status[ticket.status] = (status[ticket.status] || 0) + 1;
      priority[ticket.priority] = (priority[ticket.priority] || 0) + 1;
      const category = ticket.category || "Uncategorized";
      categories[category] = (categories[category] || 0) + 1;
      const day = ticket.createdAt.toISOString().slice(0, 10);
      daily[day] = (daily[day] || 0) + 1;

      if (ticket.resolvedAt) {
        resolutionMs += ticket.resolvedAt.getTime() - ticket.createdAt.getTime();
        resolvedCount++;
      }

      if (ticket.assignedAgent) {
        const id = ticket.assignedAgent.id;
        agents[id] ??= {
          agentId: id, agentName: ticket.assignedAgent.name,
          assigned: 0, resolved: 0,
        };
        agents[id].assigned++;
      }

      if (ticket.resolvedBy) {
        const id = ticket.resolvedBy.id;
        agents[id] ??= {
          agentId: id, agentName: ticket.resolvedBy.name,
          assigned: 0, resolved: 0,
        };
        agents[id].resolved++;
      }
    }

    const averageResolutionHours = resolvedCount
      ? Math.round(resolutionMs / resolvedCount / 3600000 * 100) / 100
      : null;

    const last30Days = Object.entries(daily)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([date, count]) => ({ date, count }));

    return {
      totalTickets: tickets.length,
      status,
      priority,
      categories,
      last30Days,
      averageResolutionHours,
      resolvedTicketsWithRecordedTime: resolvedCount,
      agentPerformance: Object.values(agents),
    };
  }
}
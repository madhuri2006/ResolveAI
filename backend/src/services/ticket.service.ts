import { prisma } from "../config/database";
import { Prisma } from "@prisma/client";

export async function createTicket(data: {
  title: string;
  description: string;
  organizationId: string;
  customerId: string;
}) {
  const policy = await prisma.slaPolicy.findUnique({
    where: {
      organizationId_priority: {
        organizationId: data.organizationId,
        priority: "MEDIUM",
      },
    },
  });

  const now = new Date();
  const responseMinutes = policy?.responseMinutes ?? 480;
  const resolutionMinutes = policy?.resolutionMinutes ?? 1440;

  return prisma.ticket.create({
    data: {
      title: data.title,
      description: data.description,
      organizationId: data.organizationId,
      customerId: data.customerId,
      responseDueAt: new Date(now.getTime() + responseMinutes * 60000),
      resolutionDueAt: new Date(now.getTime() + resolutionMinutes * 60000),
    },
  });
}

export async function getTickets(
  organizationId: string,
  userId: string,
  role: string
) {
  return prisma.ticket.findMany({
    where: {
      organizationId,
      ...(role === "CUSTOMER" ? { customerId: userId } : {}),
    },
    include: {
      customer: {
        select: { id: true, name: true, email: true },
      },
      assignedAgent: {
        select: { id: true, name: true, email: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getTicketById(
  id: string,
  organizationId: string,
  userId: string,
  role: string
) {
  return prisma.ticket.findFirst({
    where: {
      id,
      organizationId,
      ...(role === "CUSTOMER" ? { customerId: userId } : {}),
    },
    include: {
      customer: {
        select: { id: true, name: true, email: true },
      },
      assignedAgent: {
        select: { id: true, name: true, email: true },
      },
    },
  });
}

export async function updateTicketStatus(
  id: string,
  organizationId: string,
  status: string,
  resolvedById: string
) {
  const ticket = await prisma.ticket.findFirst({
    where: { id, organizationId },
  });

  if (!ticket) return null;

  const isResolving = status === "RESOLVED";

  return prisma.ticket.update({
    where: { id },
    data: {
      status,
      resolvedAt: isResolving ? new Date() : null,
      resolvedById: isResolving ? resolvedById : null,
    },
    include: {
      assignedAgent: {
        select: { id: true, name: true, email: true },
      },
      resolvedBy: {
        select: { id: true, name: true },
      },
    },
  });
}

// Agent dashboard: filtered and paginated tickets
export async function getAgentTickets(
  organizationId: string,
  filters: {
    status?: string;
    priority?: string;
    category?: string;
    department?: string;
    sentiment?: string;
    search?: string;
    assignedToMe?: boolean;
    userId?: string;
    page: number;
    limit: number;
  }
) {
  const where: Prisma.TicketWhereInput = {
    organizationId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.department ? { department: filters.department } : {}),
    ...(filters.sentiment ? { sentiment: filters.sentiment } : {}),
    ...(filters.assignedToMe && filters.userId
      ? { assignedAgentId: filters.userId }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { title: { contains: filters.search, mode: "insensitive" } },
            { description: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [tickets, total] = await Promise.all([
    prisma.ticket.findMany({
      where,
      include: {
        customer: {
          select: { id: true, name: true, email: true },
        },
        assignedAgent: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
    prisma.ticket.count({ where }),
  ]);

  return {
    tickets,
    pagination: {
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

// Agent dashboard: organization-level ticket statistics
export async function getAgentTicketStats(organizationId: string) {
  const [
    total,
    open,
    inProgress,
    resolved,
    closed,
    highPriority,
    criticalPriority,
  ] = await Promise.all([
    prisma.ticket.count({ where: { organizationId } }),
    prisma.ticket.count({ where: { organizationId, status: "OPEN" } }),
    prisma.ticket.count({ where: { organizationId, status: "IN_PROGRESS" } }),
    prisma.ticket.count({ where: { organizationId, status: "RESOLVED" } }),
    prisma.ticket.count({ where: { organizationId, status: "CLOSED" } }),
    prisma.ticket.count({ where: { organizationId, priority: "HIGH" } }),
    prisma.ticket.count({ where: { organizationId, priority: "CRITICAL" } }),
  ]);

  return {
    total,
    byStatus: {
      open,
      inProgress,
      resolved,
      closed,
    },
    byPriority: {
      high: highPriority,
      critical: criticalPriority,
    },
  };
}

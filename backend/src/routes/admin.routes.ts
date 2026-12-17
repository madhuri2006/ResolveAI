import { Router, Response } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../config/database";
import { analyzeAndSaveTicket } from "../services/ai.service";
import {
  authenticate,
  authorize,
  AuthenticatedRequest,
} from "../middleware/auth.middleware";

const router = Router();

router.use(authenticate, authorize("ADMIN"));

// 1. ADMIN DASHBOARD
router.get("/dashboard", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;

    const [
      organization,
      totalUsers,
      customers,
      agents,
      totalTickets,
      openTickets,
      inProgressTickets,
      resolvedTickets,
      closedTickets,
      activeUsers,
    ] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: auth.organizationId },
        select: { id: true, name: true, createdAt: true },
      }),
      prisma.user.count({ where: { organizationId: auth.organizationId } }),
      prisma.user.count({ where: { organizationId: auth.organizationId, role: "CUSTOMER" } }),
      prisma.user.count({ where: { organizationId: auth.organizationId, role: "AGENT" } }),
      prisma.ticket.count({ where: { organizationId: auth.organizationId } }),
      prisma.ticket.count({ where: { organizationId: auth.organizationId, status: "OPEN" } }),
      prisma.ticket.count({ where: { organizationId: auth.organizationId, status: "IN_PROGRESS" } }),
      prisma.ticket.count({ where: { organizationId: auth.organizationId, status: "RESOLVED" } }),
      prisma.ticket.count({ where: { organizationId: auth.organizationId, status: "CLOSED" } }),
      prisma.user.count({ where: { organizationId: auth.organizationId, isActive: true } }),
    ]);

    res.json({
      success: true,
      data: {
        organization,
        users: { total: totalUsers, customers, agents, active: activeUsers },
        tickets: {
          total: totalTickets,
          open: openTickets,
          inProgress: inProgressTickets,
          resolved: resolvedTickets,
          closed: closedTickets,
        },
      },
    });
  } catch (error) {
    console.error("Admin dashboard error:", error);
    res.status(500).json({ success: false, message: "Unable to load admin dashboard." });
  }
});

// 2. USER MANAGEMENT
router.get("/users", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;
    const role = typeof req.query.role === "string" ? req.query.role.toUpperCase() : undefined;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

    if (role && !["CUSTOMER", "AGENT", "ADMIN"].includes(role)) {
      res.status(400).json({ success: false, message: "Invalid role filter." });
      return;
    }

    const users = await prisma.user.findMany({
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
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: { users } });
  } catch (error) {
    console.error("Admin users error:", error);
    res.status(500).json({ success: false, message: "Unable to retrieve users." });
  }
});

// Create an agent in the administrator's organization
router.post("/agents", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.toLowerCase().trim() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
      res.status(400).json({
        success: false,
        message: "Provide a valid name, email, and password of at least 12 characters.",
      });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { email } });

    if (existing) {
      res.status(409).json({ success: false, message: "This email is already registered." });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const agent = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: "AGENT",
        organizationId: auth.organizationId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    res.status(201).json({
      success: true,
      message: "Agent created successfully.",
      data: { user: agent },
    });
  } catch (error) {
    console.error("Create agent error:", error);
    res.status(500).json({ success: false, message: "Unable to create agent." });
  }
});

// Activate/deactivate a customer or agent
router.patch("/users/:id/status", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;
    const userId = req.params.id;
    const isActive = req.body.isActive;

    if (typeof isActive !== "boolean") {
      res.status(400).json({ success: false, message: "isActive must be true or false." });
      return;
    }

    if (userId === auth.userId) {
      res.status(400).json({ success: false, message: "You cannot deactivate your own account." });
      return;
    }

    const target = await prisma.user.findFirst({
      where: { id: userId, organizationId: auth.organizationId },
    });

    if (!target) {
      res.status(404).json({ success: false, message: "User not found in your organization." });
      return;
    }

    if (target.role === "ADMIN") {
      res.status(403).json({ success: false, message: "Admin accounts cannot be changed here." });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: { isActive },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    res.json({
      success: true,
      message: isActive ? "Account activated." : "Account deactivated.",
      data: { user: updated },
    });
  } catch (error) {
    console.error("Update user status error:", error);
    res.status(500).json({ success: false, message: "Unable to update account status." });
  }
});

// 3. ANALYTICS
router.get("/analytics", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;

    const tickets = await prisma.ticket.findMany({
      where: { organizationId: auth.organizationId },
      select: {
        id: true,
        status: true,
        priority: true,
        category: true,
        createdAt: true,
        resolvedAt: true,
        assignedAgentId: true,
        resolvedById: true,
        assignedAgent: { select: { id: true, name: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    const status: Record<string, number> = {};
    const priority: Record<string, number> = {};
    const categories: Record<string, number> = {};
    const daily: Record<string, number> = {};
    const agentStats: Record<string, {
      agentId: string;
      agentName: string;
      assigned: number;
      resolved: number;
    }> = {};

    let totalResolutionMs = 0;
    let resolvedWithTime = 0;

    for (const ticket of tickets) {
      status[ticket.status] = (status[ticket.status] || 0) + 1;
      priority[ticket.priority] = (priority[ticket.priority] || 0) + 1;

      const category = ticket.category || "Uncategorized";
      categories[category] = (categories[category] || 0) + 1;

      const day = ticket.createdAt.toISOString().slice(0, 10);
      daily[day] = (daily[day] || 0) + 1;

      if (ticket.resolvedAt) {
        totalResolutionMs += ticket.resolvedAt.getTime() - ticket.createdAt.getTime();
        resolvedWithTime++;
      }

      if (ticket.assignedAgent) {
        const id = ticket.assignedAgent.id;
        agentStats[id] ??= {
          agentId: id,
          agentName: ticket.assignedAgent.name,
          assigned: 0,
          resolved: 0,
        };
        agentStats[id].assigned++;
      }

      if (ticket.resolvedBy) {
        const id = ticket.resolvedBy.id;
        agentStats[id] ??= {
          agentId: id,
          agentName: ticket.resolvedBy.name,
          assigned: 0,
          resolved: 0,
        };
        agentStats[id].resolved++;
      }
    }

    const averageResolutionHours = resolvedWithTime
      ? Math.round(totalResolutionMs / resolvedWithTime / 3600000 * 100) / 100
      : null;

    const last30Days = Object.entries(daily)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([date, count]) => ({ date, count }));

    res.json({
      success: true,
      data: {
        totalTickets: tickets.length,
        status,
        priority,
        categories,
        last30Days,
        averageResolutionHours,
        resolvedTicketsWithRecordedTime: resolvedWithTime,
        agentPerformance: Object.values(agentStats),
      },
    });
  } catch (error) {
    console.error("Admin analytics error:", error);
    res.status(500).json({ success: false, message: "Unable to load analytics." });
  }
});


// 4. TICKET ASSIGNMENT
router.patch("/tickets/:id/assign", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;
    const ticketId = req.params.id;
    const agentId = req.body.agentId;

    if (typeof agentId !== "string" || !agentId.trim()) {
      res.status(400).json({
        success: false,
        message: "A valid agentId is required.",
      });
      return;
    }

    const [ticket, agent] = await Promise.all([
      prisma.ticket.findFirst({
        where: {
          id: ticketId,
          organizationId: auth.organizationId,
        },
      }),
      prisma.user.findFirst({
        where: {
          id: agentId,
          organizationId: auth.organizationId,
          role: "AGENT",
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
      }),
    ]);

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
      return;
    }

    if (!agent) {
      res.status(404).json({
        success: false,
        message: "Active support agent not found in your organization.",
      });
      return;
    }

    const updatedTicket = await prisma.ticket.update({
      where: { id: ticketId },
      data: { assignedAgentId: agent.id },
      include: {
        assignedAgent: {
          select: { id: true, name: true, email: true },
        },
        customer: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    res.json({
      success: true,
      message: "Ticket assigned successfully.",
      data: { ticket: updatedTicket },
    });
  } catch (error) {
    console.error("Ticket assignment error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to assign ticket.",
    });
  }
});

/**
 * AGENT WORKLOAD
 * Returns every agent, including agents with zero assigned tickets.
 */
router.get("/agents/workload", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;

    const agents = await prisma.user.findMany({
      where: {
        organizationId: auth.organizationId,
        role: "AGENT",
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { name: "asc" },
    });

    const agentIds = agents.map((agent) => agent.id);

    const tickets = agentIds.length
      ? await prisma.ticket.findMany({
          where: {
            organizationId: auth.organizationId,
            OR: [
              { assignedAgentId: { in: agentIds } },
              { resolvedById: { in: agentIds } },
            ],
          },
          select: {
            assignedAgentId: true,
            resolvedById: true,
            status: true,
          },
        })
      : [];

    const workload = agents.map((agent) => {
      const assigned = tickets.filter(
        (ticket) => ticket.assignedAgentId === agent.id
      );

      const resolvedByAgent = tickets.filter(
        (ticket) => ticket.resolvedById === agent.id
      ).length;

      const openTickets = assigned.filter(
        (ticket) => ticket.status === "OPEN"
      ).length;

      const inProgressTickets = assigned.filter(
        (ticket) => ticket.status === "IN_PROGRESS"
      ).length;

      const resolvedAssignedTickets = assigned.filter(
        (ticket) => ticket.status === "RESOLVED"
      ).length;

      const closedAssignedTickets = assigned.filter(
        (ticket) => ticket.status === "CLOSED"
      ).length;

      const pendingTickets = openTickets + inProgressTickets;

      return {
        ...agent,
        assignedTickets: assigned.length,
        openTickets,
        inProgressTickets,
        pendingTickets,
        resolvedAssignedTickets,
        closedAssignedTickets,
        resolvedByAgent,
        resolutionRate: assigned.length
          ? Math.round(
              (resolvedAssignedTickets / assigned.length) * 100
            )
          : 0,
      };
    });

    res.json({
      success: true,
      data: {
        agents: workload,
        summary: {
          totalAgents: agents.length,
          activeAgents: agents.filter((agent) => agent.isActive).length,
          inactiveAgents: agents.filter((agent) => !agent.isActive).length,
          totalPending: workload.reduce(
            (sum, agent) => sum + agent.pendingTickets, 0
          ),
          totalAssigned: workload.reduce(
            (sum, agent) => sum + agent.assignedTickets, 0
          ),
        },
      },
    });
  } catch (error) {
    console.error("Agent workload error:", error);
    res.status(500).json({
      success: false,
      message: "Could not load agent workload.",
    });
  }
});

const DEFAULT_SLA_POLICIES = [
  { priority: "CRITICAL", responseMinutes: 60, resolutionMinutes: 240 },
  { priority: "HIGH", responseMinutes: 240, resolutionMinutes: 720 },
  { priority: "MEDIUM", responseMinutes: 480, resolutionMinutes: 1440 },
  { priority: "LOW", responseMinutes: 1440, resolutionMinutes: 4320 },
];

// GET SLA policies. Missing defaults are initialized automatically.
router.get("/sla/policies", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const organizationId = req.auth!.organizationId;

    for (const policy of DEFAULT_SLA_POLICIES) {
      await prisma.slaPolicy.upsert({
        where: {
          organizationId_priority: {
            organizationId,
            priority: policy.priority,
          },
        },
        update: {},
        create: { organizationId, ...policy },
      });
    }

    const policies = await prisma.slaPolicy.findMany({
      where: { organizationId },
      orderBy: { priority: "asc" },
    });

    res.json({ success: true, data: { policies } });
  } catch (error) {
    console.error("SLA policies error:", error);
    res.status(500).json({ success: false, message: "Unable to load SLA policies." });
  }
});

// UPDATE SLA policies.
router.put("/sla/policies", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const organizationId = req.auth!.organizationId;
    const policies = req.body.policies;

    if (!Array.isArray(policies) || policies.length !== 4) {
      res.status(400).json({
        success: false,
        message: "Provide all four priority policies.",
      });
      return;
    }

    const allowed = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
    const seen = new Set<string>();

    for (const policy of policies) {
      if (
        !policy ||
        !allowed.includes(policy.priority) ||
        seen.has(policy.priority) ||
        !Number.isInteger(policy.responseMinutes) ||
        !Number.isInteger(policy.resolutionMinutes) ||
        policy.responseMinutes < 1 ||
        policy.resolutionMinutes < 1 ||
        policy.responseMinutes > 525600 ||
        policy.resolutionMinutes > 525600
      ) {
        res.status(400).json({
          success: false,
          message: "Each priority must have unique positive response and resolution minutes (maximum one year).",
        });
        return;
      }
      seen.add(policy.priority);
    }

    const saved = await prisma.$transaction(
      policies.map((policy: {
        priority: string;
        responseMinutes: number;
        resolutionMinutes: number;
      }) =>
        prisma.slaPolicy.upsert({
          where: {
            organizationId_priority: {
              organizationId,
              priority: policy.priority,
            },
          },
          update: {
            responseMinutes: policy.responseMinutes,
            resolutionMinutes: policy.resolutionMinutes,
          },
          create: { organizationId, ...policy },
        })
      )
    );

    res.json({
      success: true,
      message: "SLA policies updated. Existing ticket deadlines remain unchanged.",
      data: { policies: saved },
    });
  } catch (error) {
    console.error("Update SLA policies error:", error);
    res.status(500).json({ success: false, message: "Unable to update SLA policies." });
  }
});

// GET organization SLA performance.
router.get("/sla/metrics", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const organizationId = req.auth!.organizationId;
    const now = new Date();

    const tickets = await prisma.ticket.findMany({
      where: { organizationId },
      select: {
        id: true,
        status: true,
        firstResponseAt: true,
        responseDueAt: true,
        resolutionDueAt: true,
        resolvedAt: true,
      },
    });

    let responseBreached = 0;
    let resolutionBreached = 0;
    let responseMet = 0;
    let resolutionMet = 0;

    let onTrack = 0;
    let atRisk = 0;
    let breached = 0;
    let completed = 0;
    let noDeadline = 0;

    for (const ticket of tickets) {
      const isCompleted = ["RESOLVED", "CLOSED"].includes(
        String(ticket.status).toUpperCase()
      );

      if (isCompleted) completed++;

      // Compliance metrics use actual recorded timestamps.
      const responseLate = !!ticket.responseDueAt && (
        ticket.firstResponseAt
          ? ticket.firstResponseAt > ticket.responseDueAt
          : !isCompleted && now > ticket.responseDueAt
      );

      const resolutionLate = !!ticket.resolutionDueAt && (
        isCompleted
          ? !!ticket.resolvedAt &&
            ticket.resolvedAt > ticket.resolutionDueAt
          : now > ticket.resolutionDueAt
      );

      if (
        ticket.firstResponseAt &&
        ticket.responseDueAt &&
        !responseLate
      ) {
        responseMet++;
      }

      if (responseLate) responseBreached++;

      if (
        isCompleted &&
        ticket.resolvedAt &&
        ticket.resolutionDueAt &&
        !resolutionLate
      ) {
        resolutionMet++;
      }

      if (resolutionLate) resolutionBreached++;

      // Completed tickets are their own dashboard category.
      if (isCompleted) continue;

      const hasDeadline = !!(
        ticket.responseDueAt || ticket.resolutionDueAt
      );

      if (!hasDeadline) {
        noDeadline++;
        continue;
      }

      const ticketBreached = responseLate || resolutionLate;

      const responseRisk =
        !ticket.firstResponseAt &&
        !!ticket.responseDueAt &&
        ticket.responseDueAt.getTime() - now.getTime() <= 60 * 60 * 1000;

      const resolutionRisk =
        !!ticket.resolutionDueAt &&
        ticket.resolutionDueAt.getTime() - now.getTime() <= 60 * 60 * 1000;

      if (ticketBreached) {
        breached++;
      } else if (responseRisk || resolutionRisk) {
        atRisk++;
      } else {
        onTrack++;
      }
    }

    res.json({
      success: true,
      data: {
        totalTickets: tickets.length,
        onTrack,
        atRisk,
        breached,
        completed,
        noDeadline,
        responseBreached,
        resolutionBreached,
        responseMet,
        resolutionMet,
      },
    });
  } catch (error) {
    console.error("SLA metrics error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to load SLA metrics."
    });
  }
});

// AI BULK RETRY
router.post("/ai/retry-failed", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const auth = req.auth!;
    const requestedLimit = Number(req.body?.limit ?? 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(10, Math.max(1, Math.floor(requestedLimit)))
      : 10;

    const tickets = await prisma.ticket.findMany({
      where: {
        organizationId: auth.organizationId,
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
        const result = await analyzeAndSaveTicket(ticket);
        if (result.aiStatus === "COMPLETED") {
          completed++;
        } else {
          failed++;
        }
      } catch (error) {
        failed++;
        console.error("AI retry failed for ticket:", ticket.id, error);
      }
    }

    res.json({
      success: true,
      message: "AI retry batch finished.",
      data: {
        attempted: tickets.length,
        completed,
        failed,
      },
    });
  } catch (error) {
    console.error("Bulk AI retry error:", error);
    res.status(500).json({
      success: false,
      message: "Could not retry failed AI classifications.",
    });
  }
});

export default router;
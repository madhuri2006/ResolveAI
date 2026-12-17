import { Request, Response } from "express";
import { z } from "zod";
import { AuthenticatedRequest } from "../middleware/auth.middleware";
import { analyzeAndSaveTicket, generateTicketReply } from "../services/ai.service";
import {
  createTicket,
  getTickets,
  getTicketById,
  updateTicketStatus,
  getAgentTickets,
  getAgentTicketStats,
} from "../services/ticket.service";

const createTicketSchema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(10).max(5000),
});

const statusSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
});

const agentFilterSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  category: z.enum([
    "TECHNICAL", "BILLING", "ACCOUNT", "DELIVERY",
    "REFUND", "GENERAL", "OTHER"
  ]).optional(),
  department: z.enum([
    "TECHNICAL_SUPPORT", "BILLING_SUPPORT", "ACCOUNT_SUPPORT",
    "DELIVERY_SUPPORT", "CUSTOMER_SUCCESS", "GENERAL_SUPPORT"
  ]).optional(),
  sentiment: z.enum(["POSITIVE", "NEUTRAL", "NEGATIVE"]).optional(),
  search: z.string().trim().max(150).optional(),
  assignedToMe: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export async function createTicketController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;
    const parsed = createTicketSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket details.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const createdTicket = await createTicket({
      ...parsed.data,
      organizationId: auth.organizationId,
      customerId: auth.userId,
    });

    const ticket = await analyzeAndSaveTicket(createdTicket);

    res.status(201).json({
      success: true,
      message: "Ticket created successfully.",
      data: { ticket },
    });
  } catch (error) {
    console.error("Create ticket error:", error);
    res.status(500).json({
      success: false,
      message: "Could not create ticket.",
    });
  }
}

export async function getTicketsController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;

    const tickets = await getTickets(
      auth.organizationId,
      auth.userId,
      auth.role
    );

    res.status(200).json({
      success: true,
      data: { tickets, count: tickets.length },
    });
  } catch (error) {
    console.error("Get tickets error:", error);
    res.status(500).json({
      success: false,
      message: "Could not retrieve tickets.",
    });
  }
}

export async function getTicketByIdController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;

    const ticket = await getTicketById(
      req.params.id,
      auth.organizationId,
      auth.userId,
      auth.role
    );

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { ticket },
    });
  } catch (error) {
    console.error("Get ticket error:", error);
    res.status(500).json({
      success: false,
      message: "Could not retrieve ticket.",
    });
  }
}


// Retry AI classification for one ticket.
export async function retryTicketAIController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;

    const ticket = await getTicketById(
      req.params.id,
      auth.organizationId,
      auth.userId,
      auth.role
    );

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
      return;
    }

    const updatedTicket = await analyzeAndSaveTicket({
      id: ticket.id,
      title: ticket.title,
      description: ticket.description,
    });

    res.status(200).json({
      success: updatedTicket.aiStatus === "COMPLETED",
      message: updatedTicket.aiStatus === "COMPLETED"
        ? "AI classification completed."
        : "AI classification failed. Check the backend logs and Gemini configuration.",
      data: { ticket: updatedTicket },
    });
  } catch (error) {
    console.error("Retry ticket AI error:", error);
    res.status(500).json({
      success: false,
      message: "Could not retry AI classification.",
    });
  }
}
export async function updateTicketStatusController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;
    const parsed = statusSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid status. Use OPEN, IN_PROGRESS, RESOLVED or CLOSED.",
      });
      return;
    }

    const ticket = await updateTicketStatus(
      req.params.id,
      auth.organizationId,
      parsed.data.status,
      auth.userId
    );

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Ticket status updated successfully.",
      data: { ticket },
    });
  } catch (error) {
    console.error("Update ticket status error:", error);
    res.status(500).json({
      success: false,
      message: "Could not update ticket status.",
    });
  }
}

// Agent dashboard: ticket list with filters and pagination
export async function getAgentTicketsController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;
    const parsed = agentFilterSchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid dashboard filters.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await getAgentTickets(
      auth.organizationId,
      {
        ...parsed.data,
        assignedToMe: parsed.data.assignedToMe === "true",
        userId: auth.userId,
      }
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Agent tickets error:", error);
    res.status(500).json({
      success: false,
      message: "Could not retrieve agent tickets.",
    });
  }
}

// Agent dashboard: ticket statistics
export async function getAgentTicketStatsController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;
    const stats = await getAgentTicketStats(auth.organizationId);

    res.status(200).json({
      success: true,
      data: { stats },
    });
  } catch (error) {
    console.error("Agent ticket stats error:", error);
    res.status(500).json({
      success: false,
      message: "Could not retrieve dashboard statistics.",
    });
  }
}


// Generate a customer-facing reply using Gemini
export async function generateTicketReplyController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthenticatedRequest).auth!;

    const parsed = z.object({
      tone: z.enum(["Professional", "Empathetic", "Concise"])
        .default("Empathetic"),
    }).safeParse(req.body ?? {});

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid reply tone.",
      });
      return;
    }

    const ticket = await getTicketById(
      req.params.id,
      auth.organizationId,
      auth.userId,
      auth.role
    );

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
      return;
    }

    const reply = await generateTicketReply(ticket, parsed.data.tone);

    res.status(200).json({
      success: true,
      message: "AI reply generated successfully.",
      data: { reply },
    });
  } catch (error) {
    console.error("Generate AI reply error:", error);

    res.status(500).json({
      success: false,
      message: "Could not generate an AI reply. Please try again.",
    });
  }
}

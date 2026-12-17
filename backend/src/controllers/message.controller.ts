import { Request, Response } from "express";
import { z } from "zod";
import { AuthenticatedRequest } from "../middleware/auth.middleware";
import {
  getTicketMessages,
  createTicketMessage,
} from "../services/message.service";

const messageSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});

export async function getMessagesController(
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

    const messages = await getTicketMessages(
      req.params.id,
      auth.organizationId,
      auth.userId,
      auth.role
    );

    if (messages === null) {
      res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { messages },
    });
  } catch (error) {
    console.error("Get messages error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve messages.",
    });
  }
}

export async function createMessageController(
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

    const validation = messageSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Message must contain between 1 and 5000 characters.",
      });
      return;
    }

    const message = await createTicketMessage(
      req.params.id,
      auth.organizationId,
      auth.userId,
      auth.role,
      validation.data.content
    );

    if (!message) {
      res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Message sent successfully.",
      data: { message },
    });
  } catch (error) {
    console.error("Create message error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to send message.",
    });
  }
}
import {
  Router } from "express";
import { authenticate,
  authorize } from "../middleware/auth.middleware";
import {
  createTicketController,
  getTicketsController,
  getTicketByIdController,
  updateTicketStatusController,
  getAgentTicketsController,
  getAgentTicketStatsController,
  generateTicketReplyController,
  retryTicketAIController
} from "../controllers/ticket.controller";

import {
  getMessagesController,
  createMessageController,
} from "../controllers/message.controller";
const router = Router();

router.use(authenticate);

router.post("/", createTicketController);
router.get("/", getTicketsController);

// Agent dashboard routes must come before /:id
router.get(
  "/agent",
  authorize("AGENT", "ADMIN"),
  getAgentTicketsController
);

router.get(
  "/agent/stats",
  authorize("AGENT", "ADMIN"),
  getAgentTicketStatsController
);

router.post(
  "/:id/retry-ai",
  authorize("AGENT", "ADMIN"),
  retryTicketAIController
);
router.post(
  "/:id/ai-reply",
  authorize("AGENT", "ADMIN"),
  generateTicketReplyController);

router.get("/:id/messages", getMessagesController);
router.post("/:id/messages", createMessageController);
router.get("/:id", getTicketByIdController);

router.patch(
  "/:id/status",
  authorize("AGENT", "ADMIN"),
  updateTicketStatusController
);

export default router;


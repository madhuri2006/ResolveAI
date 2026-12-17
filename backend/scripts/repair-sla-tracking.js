require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const defaults = {
  CRITICAL: { responseMinutes: 60, resolutionMinutes: 240 },
  HIGH: { responseMinutes: 240, resolutionMinutes: 720 },
  MEDIUM: { responseMinutes: 480, resolutionMinutes: 1440 },
  LOW: { responseMinutes: 1440, resolutionMinutes: 4320 },
};

async function main() {
  const tickets = await prisma.ticket.findMany({
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          sender: { select: { role: true } }
        }
      }
    }
  });

  let responsesRecovered = 0;
  let activeTicketsRestarted = 0;

  for (const ticket of tickets) {
    const priority = String(ticket.priority || "MEDIUM").toUpperCase();

    const policy = await prisma.slaPolicy.findUnique({
      where: {
        organizationId_priority: {
          organizationId: ticket.organizationId,
          priority
        }
      }
    });

    const sla = policy || defaults[priority] || defaults.MEDIUM;

    const firstAgentReply = ticket.messages.find(
      message => ["AGENT", "ADMIN"].includes(
        String(message.sender.role).toUpperCase()
      )
    );

    const data = {};

    if (!ticket.firstResponseAt && firstAgentReply) {
      data.firstResponseAt = firstAgentReply.createdAt;
      responsesRecovered++;
    }

    const isActive = !["RESOLVED", "CLOSED"].includes(
      String(ticket.status).toUpperCase()
    );

    if (isActive) {
      const now = new Date();

      // Start SLA monitoring for existing active tickets from now.
      // New tickets continue to use their normal creation-time deadlines.
      if (!ticket.firstResponseAt && !firstAgentReply) {
        data.responseDueAt = new Date(
          now.getTime() + sla.responseMinutes * 60000
        );
      }

      data.resolutionDueAt = new Date(
        now.getTime() + sla.resolutionMinutes * 60000
      );

      activeTicketsRestarted++;
    }

    if (Object.keys(data).length > 0) {
      await prisma.ticket.update({
        where: { id: ticket.id },
        data
      });
    }
  }

  console.log("SLA tracking repair completed.");
  console.log("First responses recovered:", responsesRecovered);
  console.log("Active tickets restarted:", activeTicketsRestarted);
  console.log("Tickets inspected:", tickets.length);
}

main()
  .catch(error => {
    console.error("SLA repair failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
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
    where: {
      OR: [
        { responseDueAt: null },
        { resolutionDueAt: null },
      ],
    },
    select: {
      id: true,
      organizationId: true,
      priority: true,
      createdAt: true,
      responseDueAt: true,
      resolutionDueAt: true,
    },
  });

  let updated = 0;

  for (const ticket of tickets) {
    const priority = String(ticket.priority || "MEDIUM").toUpperCase();

    const policy = await prisma.slaPolicy.findUnique({
      where: {
        organizationId_priority: {
          organizationId: ticket.organizationId,
          priority,
        },
      },
    });

    const selected = policy || defaults[priority] || defaults.MEDIUM;

    const responseDueAt =
      ticket.responseDueAt ||
      new Date(ticket.createdAt.getTime() + selected.responseMinutes * 60000);

    const resolutionDueAt =
      ticket.resolutionDueAt ||
      new Date(ticket.createdAt.getTime() + selected.resolutionMinutes * 60000);

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        responseDueAt,
        resolutionDueAt,
      },
    });

    updated++;
  }

  console.log(`SLA backfill completed. Tickets updated: ${updated}`);
}

main()
  .catch((error) => {
    console.error("SLA backfill failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
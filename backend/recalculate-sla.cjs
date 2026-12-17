const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const tickets = await prisma.ticket.findMany({
    where: { aiStatus: "COMPLETED" },
    select: {
      id: true,
      title: true,
      priority: true,
      organizationId: true,
      createdAt: true
    }
  });

  let updated = 0;

  for (const ticket of tickets) {
    const policy = await prisma.slaPolicy.findUnique({
      where: {
        organizationId_priority: {
          organizationId: ticket.organizationId,
          priority: ticket.priority
        }
      }
    });

    if (!policy) {
      console.log("Skipped: missing policy", ticket.priority);
      continue;
    }

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        responseDueAt: new Date(
          ticket.createdAt.getTime() + policy.responseMinutes * 60000
        ),
        resolutionDueAt: new Date(
          ticket.createdAt.getTime() + policy.resolutionMinutes * 60000
        )
      }
    });

    updated++;
  }

  console.log("Tickets recalculated:", updated);
}

main().catch(console.error).finally(() => prisma.$disconnect());

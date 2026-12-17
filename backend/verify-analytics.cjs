const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const tickets = await prisma.ticket.findMany({
    select: {
      id: true,
      status: true,
      priority: true,
      category: true,
      createdAt: true,
      resolvedAt: true
    }
  });

  console.log("\nTOTAL:", tickets.length);

  for (const field of ["status", "priority", "category"]) {
    const counts = {};
    tickets.forEach(t => {
      const key = t[field] || "UNCATEGORIZED";
      counts[key] = (counts[key] || 0) + 1;
    });
    console.log(`\n${field.toUpperCase()}:`, counts);
  }

  console.log("\nRESOLUTION RECORDS:");
  tickets.filter(t => t.resolvedAt).forEach(t => {
    console.log({
      id: t.id,
      status: t.status,
      createdAt: t.createdAt,
      resolvedAt: t.resolvedAt,
      hours: (t.resolvedAt - t.createdAt) / 3600000
    });
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

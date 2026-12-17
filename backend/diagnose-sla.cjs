const { PrismaClient } = require("@prisma/client");
const fs = require("fs");
const prisma = new PrismaClient();

async function main() {
  console.log("\n--- CURRENT SLA POLICIES ---");
  const policies = await prisma.slaPolicy.findMany();
  console.table(policies.map(p => ({
    priority: p.priority,
    responseMinutes: p.responseMinutes,
    resolutionMinutes: p.resolutionMinutes
  })));

  console.log("\n--- RECENT TICKETS AND DEADLINES ---");
  const tickets = await prisma.ticket.findMany({
    orderBy: { createdAt: "desc" },
    take: 8,
    select: {
      title: true,
      priority: true,
      aiStatus: true,
      createdAt: true,
      responseDueAt: true,
      resolutionDueAt: true,
      firstResponseAt: true,
      resolvedAt: true
    }
  });

  console.table(tickets.map(t => ({
    title: t.title,
    priority: t.priority,
    aiStatus: t.aiStatus,
    createdAt: t.createdAt?.toISOString(),
    responseDueAt: t.responseDueAt?.toISOString() || "NULL",
    resolutionDueAt: t.resolutionDueAt?.toISOString() || "NULL",
    firstResponseAt: t.firstResponseAt?.toISOString() || "NULL"
  })));

  console.log("\n--- SLA CODE CHECK ---");
  for (const file of [
    "src/services/ai.service.ts",
    "src/services/ticket.service.ts",
    "src/services/message.service.ts"
  ]) {
    console.log("\nFILE:", file);
    const content = fs.readFileSync(file, "utf8");
    content.split(/\r?\n/).forEach((line, i) => {
      if (/responseDueAt|resolutionDueAt|firstResponseAt|slaPolicy|priority: result.priority/.test(line)) {
        console.log(`${i + 1}: ${line.trim()}`);
      }
    });
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());

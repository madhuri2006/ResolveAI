const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const customer = await prisma.user.findUnique({
    where: { email: "testcustomer@resolveai.com" }
  });

  if (!customer) throw new Error("Test customer not found.");

  const existing = await prisma.ticket.findFirst({
    where: {
      customerId: customer.id,
      title: "TEST - Account access issue"
    }
  });

  if (existing) {
    console.log("Test ticket already exists:", existing.id);
    return;
  }

  const ticket = await prisma.ticket.create({
    data: {
      title: "TEST - Account access issue",
      description: "I cannot access my test customer account.",
      organizationId: customer.organizationId,
      customerId: customer.id,
      priority: "MEDIUM",
      status: "OPEN"
    }
  });

  console.log("Test ticket created successfully:");
  console.log("Ticket ID:", ticket.id);
  console.log("Customer:", customer.email);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

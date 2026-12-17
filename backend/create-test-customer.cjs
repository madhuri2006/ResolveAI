const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const prisma = new PrismaClient();

async function main() {
  const organization = await prisma.organization.findFirst();

  if (!organization) throw new Error("No organization found.");

  const email = "testcustomer@resolveai.com";
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    console.log("Test customer already exists:", existing.email);
    return;
  }

  const passwordHash = await bcrypt.hash("TestCustomer@123", 10);

  const user = await prisma.user.create({
    data: {
      name: "Test Customer",
      email,
      password: passwordHash,
      role: "CUSTOMER",
      organizationId: organization.id
    }
  });

  console.log("Test customer created:", user.email);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

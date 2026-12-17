const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    where: { role: "CUSTOMER" },
    select: { id: true, name: true, email: true }
  });

  console.log("CUSTOMER ACCOUNTS:");
  console.table(users);
  console.log("Total customers:", users.length);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

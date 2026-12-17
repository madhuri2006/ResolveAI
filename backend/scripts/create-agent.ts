import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const organizationId = "fb1edccc-8ce0-4184-b2ba-cbf11020b7f4";
  const email = "agent@resolveai.com";
  const password = "AgentPass123!";

  const existing = await prisma.user.findUnique({
    where: { email },
  });

  if (existing) {
    console.log("Agent account already exists:", existing.email);
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const agent = await prisma.user.create({
    data: {
      name: "ResolveAI Support Agent",
      email,
      password: hashedPassword,
      role: "AGENT",
      organizationId,
    },
  });

  console.log("\nAgent account created successfully!");
  console.log("Email:", agent.email);
  console.log("Role:", agent.role);
  console.log("Organization:", agent.organizationId);
  console.log("Password:", password);
}

main()
  .catch((error) => {
    console.error("Error creating agent:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

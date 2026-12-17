import { prisma } from "../config/database";

export async function getTicketMessages(
  ticketId: string,
  organizationId: string,
  userId: string,
  role: string
) {
  const ticket = await prisma.ticket.findFirst({
    where: {
      id: ticketId,
      organizationId,
      ...(role === "CUSTOMER" ? { customerId: userId } : {}),
    },
  });

  if (!ticket) return null;

  return prisma.message.findMany({
    where: { ticketId },
    include: {
      sender: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function createTicketMessage(
  ticketId: string,
  organizationId: string,
  userId: string,
  role: string,
  content: string
) {
  const ticket = await prisma.ticket.findFirst({
    where: {
      id: ticketId,
      organizationId,
      ...(role === "CUSTOMER" ? { customerId: userId } : {}),
    },
  });

  if (!ticket) return null;

  return prisma.$transaction(async (tx) => {
    const message = await tx.message.create({
      data: {
        content,
        ticketId,
        senderId: userId,
      },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    if (role === "AGENT" || role === "ADMIN") {
      await tx.ticket.updateMany({
        where: {
          id: ticketId,
          firstResponseAt: null,
        },
        data: {
          firstResponseAt: message.createdAt,
        },
      });
    }

    return message;
  });
}
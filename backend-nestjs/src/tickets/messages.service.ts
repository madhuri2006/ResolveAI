import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class MessagesService {
  constructor(private readonly prisma: PrismaService) {}

  private async getAccessibleTicket(ticketId: string, auth: any) {
    const ticket = await this.prisma.ticket.findFirst({
      where: {
        id: ticketId,
        organizationId: auth.organizationId,
        ...(auth.role === "CUSTOMER" ? { customerId: auth.userId } : {}),
      },
    });

    if (!ticket) throw new NotFoundException("Ticket not found.");
    return ticket;
  }

  async findMessages(ticketId: string, auth: any) {
    await this.getAccessibleTicket(ticketId, auth);

    return this.prisma.message.findMany({
      where: { ticketId },
      include: {
        sender: {
          select: { id: true, name: true, role: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async createMessage(ticketId: string, auth: any, content: string) {
    await this.getAccessibleTicket(ticketId, auth);

    const message = await this.prisma.$transaction(async (tx) => {
      const createdMessage = await tx.message.create({
        data: {
          content: content.trim(),
          ticketId,
          senderId: auth.userId,
        },
        include: {
          sender: {
            select: { id: true, name: true, role: true },
          },
        },
      });

      if (auth.role === "AGENT" || auth.role === "ADMIN") {
        await tx.ticket.updateMany({
          where: {
            id: ticketId,
            organizationId: auth.organizationId,
            firstResponseAt: null,
          },
          data: {
            firstResponseAt: createdMessage.createdAt,
          },
        });
      }

      return createdMessage;
    });

    return message;
  }
}
import {
  BadRequestException,
  Injectable,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const DEFAULT_POLICIES = [
  { priority: "CRITICAL", responseMinutes: 60, resolutionMinutes: 240 },
  { priority: "HIGH", responseMinutes: 240, resolutionMinutes: 720 },
  { priority: "MEDIUM", responseMinutes: 480, resolutionMinutes: 1440 },
  { priority: "LOW", responseMinutes: 1440, resolutionMinutes: 4320 },
];

const ALLOWED = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

@Injectable()
export class SlaService {
  constructor(private readonly prisma: PrismaService) {}

  async getPolicies(organizationId: string) {
    for (const policy of DEFAULT_POLICIES) {
      await this.prisma.slaPolicy.upsert({
        where: {
          organizationId_priority: {
            organizationId,
            priority: policy.priority,
          },
        },
        update: {},
        create: { organizationId, ...policy },
      });
    }

    const policies = await this.prisma.slaPolicy.findMany({
      where: { organizationId },
      orderBy: { priority: "asc" },
    });

    return { success: true, data: { policies } };
  }

  async updatePolicies(organizationId: string, policies: any) {
    if (!Array.isArray(policies) || policies.length !== 4) {
      throw new BadRequestException({
        success: false,
        message: "Provide all four priority policies.",
      });
    }

    const seen = new Set<string>();

    for (const policy of policies) {
      if (
        !policy ||
        !ALLOWED.includes(policy.priority) ||
        seen.has(policy.priority) ||
        !Number.isInteger(policy.responseMinutes) ||
        !Number.isInteger(policy.resolutionMinutes) ||
        policy.responseMinutes < 1 ||
        policy.resolutionMinutes < 1 ||
        policy.responseMinutes > 525600 ||
        policy.resolutionMinutes > 525600
      ) {
        throw new BadRequestException({
          success: false,
          message:
            "Each priority must have unique positive response and resolution minutes (maximum one year).",
        });
      }

      seen.add(policy.priority);
    }

    const saved = await this.prisma.$transaction(
      policies.map((policy: {
        priority: string;
        responseMinutes: number;
        resolutionMinutes: number;
      }) =>
        this.prisma.slaPolicy.upsert({
          where: {
            organizationId_priority: {
              organizationId,
              priority: policy.priority,
            },
          },
          update: {
            responseMinutes: policy.responseMinutes,
            resolutionMinutes: policy.resolutionMinutes,
          },
          create: { organizationId, ...policy },
        }),
      ),
    );

    return {
      success: true,
      message:
        "SLA policies updated. Existing ticket deadlines remain unchanged.",
      data: { policies: saved },
    };
  }

  async getMetrics(organizationId: string) {
    const now = new Date();

    const tickets = await this.prisma.ticket.findMany({
      where: { organizationId },
      select: {
        id: true,
        status: true,
        firstResponseAt: true,
        responseDueAt: true,
        resolutionDueAt: true,
        resolvedAt: true,
      },
    });

    let responseBreached = 0;
    let resolutionBreached = 0;
    let responseMet = 0;
    let resolutionMet = 0;
    let onTrack = 0;
    let atRisk = 0;
    let breached = 0;
    let completed = 0;
    let noDeadline = 0;

    for (const ticket of tickets) {
      const isCompleted = ["RESOLVED", "CLOSED"].includes(
        String(ticket.status).toUpperCase(),
      );

      if (isCompleted) completed++;

      const responseLate = !!ticket.responseDueAt && (
        ticket.firstResponseAt
          ? ticket.firstResponseAt > ticket.responseDueAt
          : !isCompleted && now > ticket.responseDueAt
      );

      const resolutionLate = !!ticket.resolutionDueAt && (
        isCompleted
          ? !!ticket.resolvedAt &&
            ticket.resolvedAt > ticket.resolutionDueAt
          : now > ticket.resolutionDueAt
      );

      if (
        ticket.firstResponseAt &&
        ticket.responseDueAt &&
        !responseLate
      ) responseMet++;

      if (responseLate) responseBreached++;

      if (
        isCompleted &&
        ticket.resolvedAt &&
        ticket.resolutionDueAt &&
        !resolutionLate
      ) resolutionMet++;

      if (resolutionLate) resolutionBreached++;

      if (isCompleted) continue;

      const hasDeadline = !!(
        ticket.responseDueAt || ticket.resolutionDueAt
      );

      if (!hasDeadline) {
        noDeadline++;
        continue;
      }

      const ticketBreached = responseLate || resolutionLate;

      const responseRisk =
        !ticket.firstResponseAt &&
        !!ticket.responseDueAt &&
        ticket.responseDueAt.getTime() - now.getTime() <= 3600000;

      const resolutionRisk =
        !!ticket.resolutionDueAt &&
        ticket.resolutionDueAt.getTime() - now.getTime() <= 3600000;

      if (ticketBreached) breached++;
      else if (responseRisk || resolutionRisk) atRisk++;
      else onTrack++;
    }

    return {
      success: true,
      data: {
        totalTickets: tickets.length,
        onTrack,
        atRisk,
        breached,
        completed,
        noDeadline,
        responseBreached,
        resolutionBreached,
        responseMet,
        resolutionMet,
      },
    };
  }
}

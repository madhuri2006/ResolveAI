import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private async createToken(user: {
    id: string;
    role: string;
    organizationId: string;
  }) {
    return this.jwt.signAsync(
      { role: user.role, organizationId: user.organizationId },
      {
        subject: user.id,
        expiresIn: 86400,
        secret: this.config.getOrThrow<string>("JWT_SECRET"),
      },
    );
  }

  async register(data: {
    name: string;
    email: string;
    password: string;
    organizationName: string;
  }) {
    const email = data.email.toLowerCase().trim();

    const existing = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existing) {
      throw new ConflictException("This email is already registered.");
    }

    const password = await bcrypt.hash(data.password, 12);

    const organization = await this.prisma.organization.create({
      data: {
        name: data.organizationName,
        users: {
          create: {
            name: data.name.trim(),
            email,
            password,
            role: "CUSTOMER",
          },
        },
      },
      include: { users: true },
    });

    const user = organization.users[0];
    const token = await this.createToken(user);
    const { password: _password, ...safeUser } = user;

    return { user: safeUser, token };
  }

  async login(data: { email: string; password: string }) {
    const email = data.email.toLowerCase().trim();

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException("Invalid email or password.");
    }

    const matches = await bcrypt.compare(data.password, user.password);

    if (!matches) {
      throw new UnauthorizedException("Invalid email or password.");
    }

    const token = await this.createToken(user);
    const { password: _password, ...safeUser } = user;

    return { user: safeUser, token };
  }

  async getMe(auth: {
    userId: string;
    organizationId: string;
  }) {
    const user = await this.prisma.user.findFirst({
      where: {
        id: auth.userId,
        organizationId: auth.organizationId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        organizationId: true,
        createdAt: true,
      },
    });

    if (!user) throw new UnauthorizedException("User not found.");

    return user;
  }
}
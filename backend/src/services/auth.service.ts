import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../config/database";
import { env } from "../config/env";

const SALT_ROUNDS = 12;

export async function registerUser(data: {
  name: string;
  email: string;
  password: string;
  organizationName: string;
}) {
  const email = data.email.toLowerCase().trim();

  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw new Error("EMAIL_ALREADY_REGISTERED");
  }

  const hashedPassword = await bcrypt.hash(
    data.password,
    SALT_ROUNDS
  );

  const organization = await prisma.organization.create({
    data: {
      name: data.organizationName,
      users: {
        create: {
          name: data.name,
          email,
          password: hashedPassword,
          role: "CUSTOMER",
        },
      },
    },
    include: {
      users: true,
    },
  });

  const user = organization.users[0];

  const token = jwt.sign(
    {
      role: user.role,
      organizationId: user.organizationId,
    },
    env.JWT_SECRET,
    {
      subject: user.id,
      expiresIn: 86400,
    }
  );

  const { password, ...safeUser } = user;

  return {
    user: safeUser,
    token,
  };
}

export async function loginUser(data: {
  email: string;
  password: string;
}) {
  const email = data.email.toLowerCase().trim();

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const passwordMatches = await bcrypt.compare(
    data.password,
    user.password
  );

  if (!passwordMatches) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const token = jwt.sign(
    {
      role: user.role,
      organizationId: user.organizationId,
    },
    env.JWT_SECRET,
    {
      subject: user.id,
      expiresIn: 86400,
    }
  );

  const { password, ...safeUser } = user;

  return {
    user: safeUser,
    token,
  };
}
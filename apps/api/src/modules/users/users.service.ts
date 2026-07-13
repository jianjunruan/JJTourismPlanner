import { Injectable, NotFoundException } from "@nestjs/common";
import { User } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

export interface PublicUserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: User["role"];
  agencyId: string | null;
  emailVerified: boolean;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  toPublicProfile(user: User): PublicUserProfile {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      role: user.role,
      agencyId: user.agencyId,
      emailVerified: user.emailVerifiedAt !== null,
    };
  }

  async findPublicProfileById(id: string): Promise<PublicUserProfile> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return this.toPublicProfile(user);
  }

  async updateProfile(id: string, data: { firstName?: string; lastName?: string; phone?: string; avatarUrl?: string }) {
    const user = await this.prisma.user.update({ where: { id }, data });
    return this.toPublicProfile(user);
  }
}

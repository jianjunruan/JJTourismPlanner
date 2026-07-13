import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { AuthenticatedUser } from "../../common/types/authenticated-user";

@Injectable()
export class AgenciesService {
  constructor(private readonly prisma: PrismaService) {}

  private assertMember(agencyId: string, user: AuthenticatedUser) {
    if (user.role !== UserRole.SUPER_ADMIN && user.agencyId !== agencyId) {
      throw new ForbiddenException("You are not a member of this agency");
    }
  }

  private assertAdmin(agencyId: string, user: AuthenticatedUser) {
    this.assertMember(agencyId, user);
    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.AGENCY_ADMIN) {
      throw new ForbiddenException("Only agency admins can perform this action");
    }
  }

  async findById(id: string, user: AuthenticatedUser) {
    this.assertMember(id, user);
    const agency = await this.prisma.agency.findUnique({ where: { id } });
    if (!agency) throw new NotFoundException("Agency not found");
    return agency;
  }

  async update(id: string, user: AuthenticatedUser, data: { name?: string; logoUrl?: string; billingEmail?: string }) {
    this.assertAdmin(id, user);
    return this.prisma.agency.update({ where: { id }, data });
  }

  async listMembers(id: string, user: AuthenticatedUser) {
    this.assertMember(id, user);
    return this.prisma.user.findMany({
      where: { agencyId: id },
      select: { id: true, email: true, firstName: true, lastName: true, role: true, isActive: true, avatarUrl: true },
      orderBy: { firstName: "asc" },
    });
  }

  async inviteMember(id: string, user: AuthenticatedUser, email: string, role: UserRole) {
    this.assertAdmin(id, user);
    const target = await this.prisma.user.findUnique({ where: { email } });
    if (!target) {
      // Phase 6: send a signup invitation email for accounts that don't
      // exist yet instead of erroring. MVP requires the invitee to have
      // already registered.
      throw new NotFoundException("No user with this email has registered yet");
    }
    return this.prisma.user.update({ where: { id: target.id }, data: { agencyId: id, role } });
  }

  async updateMemberRole(id: string, user: AuthenticatedUser, memberId: string, data: { role?: UserRole; isActive?: boolean }) {
    this.assertAdmin(id, user);
    const member = await this.prisma.user.findFirst({ where: { id: memberId, agencyId: id } });
    if (!member) throw new NotFoundException("Member not found in this agency");
    return this.prisma.user.update({ where: { id: memberId }, data });
  }
}

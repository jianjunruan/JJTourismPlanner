import { randomBytes, createHash, randomUUID } from "node:crypto";
import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import { AuthProvider, UserRole } from "@prisma/client";
import { LoginInput, RegisterInput } from "@tourism-planner/shared";
import { PrismaService } from "../../database/prisma.service";
import { OAuthProfile } from "./strategies/google.strategy";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

interface IssueTokensOptions {
  userAgent?: string;
  ip?: string;
  /** Reuse an existing token family when rotating; a brand-new login starts a new family. */
  family?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(input: RegisterInput) {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }
    const passwordHash = await argon2.hash(input.password);
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        role: UserRole.TRIP_ORGANIZER,
        authProvider: AuthProvider.PASSWORD,
      },
    });
    // Email verification is a separate, non-blocking concern — Phase 6 wires
    // this to a real transactional email provider. Until then the account
    // is usable unverified; emailVerifiedAt simply stays null.
    return user;
  }

  async validateCredentials(input: LoginInput) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException("Invalid email or password");
    }
    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw new UnauthorizedException("Invalid email or password");
    }
    if (!user.isActive) {
      throw new UnauthorizedException("This account has been deactivated");
    }
    return user;
  }

  async validateOAuthLogin(profile: OAuthProfile) {
    let user = await this.prisma.user.findUnique({ where: { email: profile.email } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: profile.email,
          firstName: profile.firstName,
          lastName: profile.lastName,
          avatarUrl: profile.avatarUrl,
          role: UserRole.TRIP_ORGANIZER,
          authProvider: profile.provider === "GOOGLE" ? AuthProvider.GOOGLE : AuthProvider.FACEBOOK,
          providerId: profile.providerId,
          emailVerifiedAt: new Date(),
        },
      });
    }
    return user;
  }

  async issueTokenPair(userId: string, options: IssueTokensOptions = {}): Promise<TokenPair> {
    const accessToken = this.jwt.sign(
      { sub: userId },
      {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: this.config.get<string>("JWT_ACCESS_TTL", "15m"),
      },
    );

    const refreshToken = randomBytes(48).toString("hex");
    const tokenHash = this.hashToken(refreshToken);
    const family = options.family ?? randomUUID();
    const refreshTtlMs = this.parseTtlToMs(this.config.get<string>("JWT_REFRESH_TTL", "30d"));
    const expiresAt = new Date(Date.now() + refreshTtlMs);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        family,
        userAgent: options.userAgent,
        ip: options.ip,
        expiresAt,
      },
    });

    return { accessToken, refreshToken, refreshTokenExpiresAt: expiresAt };
  }

  /**
   * Rotates a refresh token. If the presented token has already been used
   * (revoked), the entire family is revoked — this is the reuse-detection
   * signal that the token was stolen, per docs/01-architecture.md §9.
   */
  async rotateRefreshToken(rawToken: string, options: IssueTokensOptions = {}): Promise<TokenPair> {
    const tokenHash = this.hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException("Refresh token is invalid or expired");
    }

    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { family: stored.family, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException("Refresh token reuse detected — all sessions revoked");
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokenPair(stored.userId, { ...options, family: stored.family });
  }

  async revokeFamilyForToken(rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored) return;
    await this.prisma.refreshToken.updateMany({
      where: { family: stored.family, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private parseTtlToMs(ttl: string): number {
    const match = /^(\d+)([smhd])$/.exec(ttl.trim());
    if (!match) return 30 * 24 * 60 * 60 * 1000;
    const value = Number(match[1]);
    const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2] as "s" | "m" | "h" | "d"];
    return value * unitMs;
  }
}

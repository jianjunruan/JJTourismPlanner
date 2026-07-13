import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { Throttle } from "@nestjs/throttler";
import { ConfigService } from "@nestjs/config";
import type { CookieOptions, Request, Response } from "express";
import { loginSchema, LoginInput, registerSchema, RegisterInput } from "@tourism-planner/shared";
import { Public } from "../../common/decorators/public.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { AuthService } from "./auth.service";
import { UsersService } from "../users/users.service";
import { OAuthProfile } from "./strategies/google.strategy";

const REFRESH_COOKIE = "refresh_token";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
  ) {}

  // Stricter than the global default (120/min) — registration and login
  // are the endpoints credential-stuffing and account-enumeration attacks
  // actually hit, so they get their own tight per-IP budget.
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("register")
  async register(@Body(new ZodValidationPipe(registerSchema)) dto: RegisterInput, @Res({ passthrough: true }) res: Response) {
    const user = await this.authService.register(dto);
    const tokens = await this.authService.issueTokenPair(user.id);
    this.setRefreshCookie(res, tokens.refreshToken, tokens.refreshTokenExpiresAt);
    return { user: this.usersService.toPublicProfile(user), accessToken: tokens.accessToken };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.authService.validateCredentials(dto);
    const tokens = await this.authService.issueTokenPair(user.id, {
      userAgent: req.headers["user-agent"],
      ip: req.ip,
    });
    this.setRefreshCookie(res, tokens.refreshToken, tokens.refreshTokenExpiresAt);
    return { user: this.usersService.toPublicProfile(user), accessToken: tokens.accessToken };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    if (!rawToken) {
      throw new UnauthorizedException("No refresh token provided");
    }
    const tokens = await this.authService.rotateRefreshToken(rawToken, {
      userAgent: req.headers["user-agent"],
      ip: req.ip,
    });
    this.setRefreshCookie(res, tokens.refreshToken, tokens.refreshTokenExpiresAt);
    return { accessToken: tokens.accessToken };
  }

  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    if (rawToken) {
      await this.authService.revokeFamilyForToken(rawToken);
    }
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
    return { success: true };
  }

  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.findPublicProfileById(user.id);
  }

  // --- Google OAuth ---
  @Public()
  @Get("google")
  @UseGuards(AuthGuard("google"))
  googleAuth() {
    // Passport redirects to Google's consent screen; handler body unused.
  }

  @Public()
  @Get("google/callback")
  @UseGuards(AuthGuard("google"))
  async googleCallback(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.completeOAuthLogin(req.user as OAuthProfile, res);
  }

  // --- Facebook OAuth ---
  @Public()
  @Get("facebook")
  @UseGuards(AuthGuard("facebook"))
  facebookAuth() {
    // Passport redirects to Facebook's consent screen; handler body unused.
  }

  @Public()
  @Get("facebook/callback")
  @UseGuards(AuthGuard("facebook"))
  async facebookCallback(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.completeOAuthLogin(req.user as OAuthProfile, res);
  }

  private async completeOAuthLogin(profile: OAuthProfile, res: Response) {
    const user = await this.authService.validateOAuthLogin(profile);
    const tokens = await this.authService.issueTokenPair(user.id);
    this.setRefreshCookie(res, tokens.refreshToken, tokens.refreshTokenExpiresAt);
    return { user: this.usersService.toPublicProfile(user), accessToken: tokens.accessToken };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get("NODE_ENV") === "production",
      sameSite: "strict",
      path: "/v1/auth",
    };
  }

  private setRefreshCookie(res: Response, token: string, expiresAt: Date) {
    res.cookie(REFRESH_COOKIE, token, { ...this.cookieOptions(), expires: expiresAt });
  }
}

import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { Profile, Strategy, VerifyCallback } from "passport-google-oauth20";

export interface OAuthProfile {
  provider: "GOOGLE" | "FACEBOOK";
  providerId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
}

// If OAUTH_GOOGLE_* env vars are unset, falls back to placeholder values so
// Nest can still construct the strategy at boot in local dev — the actual
// /auth/google route simply fails until real credentials are configured.
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor(config: ConfigService) {
    super({
      clientID: config.get<string>("OAUTH_GOOGLE_CLIENT_ID") || "disabled",
      clientSecret: config.get<string>("OAUTH_GOOGLE_CLIENT_SECRET") || "disabled",
      callbackURL: config.get<string>("OAUTH_GOOGLE_CALLBACK_URL") || "http://localhost:4000/v1/auth/google/callback",
      scope: ["email", "profile"],
    });
  }

  validate(_accessToken: string, _refreshToken: string, profile: Profile, done: VerifyCallback) {
    const email = profile.emails?.[0]?.value;
    if (!email) {
      return done(new Error("Google account has no email"), undefined);
    }
    const oauthProfile: OAuthProfile = {
      provider: "GOOGLE",
      providerId: profile.id,
      email,
      firstName: profile.name?.givenName ?? profile.displayName ?? "Google",
      lastName: profile.name?.familyName ?? "User",
      avatarUrl: profile.photos?.[0]?.value,
    };
    done(null, oauthProfile);
  }
}

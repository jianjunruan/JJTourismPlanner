import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { Profile, Strategy } from "passport-facebook";
import { OAuthProfile } from "./google.strategy";

type DoneCallback = (err: Error | null, user?: OAuthProfile | false) => void;

@Injectable()
export class FacebookStrategy extends PassportStrategy(Strategy, "facebook") {
  constructor(config: ConfigService) {
    super({
      clientID: config.get<string>("OAUTH_FACEBOOK_APP_ID") || "disabled",
      clientSecret: config.get<string>("OAUTH_FACEBOOK_APP_SECRET") || "disabled",
      callbackURL:
        config.get<string>("OAUTH_FACEBOOK_CALLBACK_URL") || "http://localhost:4000/v1/auth/facebook/callback",
      profileFields: ["id", "emails", "name", "photos"],
      scope: ["email"],
    });
  }

  validate(_accessToken: string, _refreshToken: string, profile: Profile, done: DoneCallback) {
    const email = profile.emails?.[0]?.value;
    if (!email) {
      return done(new Error("Facebook account has no email"));
    }
    const oauthProfile: OAuthProfile = {
      provider: "FACEBOOK",
      providerId: profile.id,
      email,
      firstName: profile.name?.givenName ?? "Facebook",
      lastName: profile.name?.familyName ?? "User",
      avatarUrl: profile.photos?.[0]?.value,
    };
    done(null, oauthProfile);
  }
}

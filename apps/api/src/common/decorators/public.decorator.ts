import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "isPublic";

// Marks a route as not requiring JwtAuthGuard — for login/register/health/
// public share links. Without this, JwtAuthGuard is applied globally so new
// endpoints are secure-by-default.
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

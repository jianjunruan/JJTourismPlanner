import { UserRole } from "@tourism-planner/shared";

// Shape of req.user attached by JwtStrategy.validate() — the decoded,
// DB-verified identity available to every guarded route handler.
export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  agencyId: string | null;
}

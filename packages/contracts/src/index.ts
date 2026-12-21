export const roles = ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"] as const;

export type Role = (typeof roles)[number];

export type AuthSession = {
  requiresOnboarding?: false;
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    organizationId: string | null;
    username?: string | null;
    email: string | null;
    role: Role;
    firstName: string;
    lastName: string;
  };
  profileAssignment?: {
    assignedToOrganization: boolean;
    assignmentStatus: "ASSIGNED" | "UNASSIGNED";
    organizationSlug: string | null;
  };
};

export type OnboardingChallenge = {
  requiresOnboarding: true;
  onboardingToken: string;
  user: {
    id: string;
    organizationId: string | null;
    username: string | null;
    email: string | null;
    role: Role;
    firstName: string;
    lastName: string;
  };
};

export type LoginResponse = AuthSession | OnboardingChallenge;

export type CompleteOnboardingResponse = {
  success: boolean;
  requiresEmailVerification: boolean;
  emailVerificationSent: boolean;
  email: string;
  username: string;
  demoVerifyToken?: string;
};

export type RegisterResponse = {
  success: boolean;
  requiresEmailVerification: boolean;
  emailVerificationSent: boolean;
  email: string;
  profileAssignment?: {
    assignedToOrganization: boolean;
    assignmentStatus: "ASSIGNED" | "UNASSIGNED";
    organizationSlug: string | null;
  };
};

export type ApiPage<T> = {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  fiscalCode: string | null;
  email: string | null;
  phone: string | null;
  settings: Record<string, unknown>;
  subscription: string;
  createdAt: string;
  updatedAt: string;
};

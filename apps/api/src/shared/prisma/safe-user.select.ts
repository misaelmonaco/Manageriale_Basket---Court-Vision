import { Prisma } from "@prisma/client";

/**
 * User fields that may leave the API. Never use `user: true` on a relation that
 * is returned to a client: it would include `passwordHash`.
 */
export const safeUserSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
} satisfies Prisma.UserSelect;

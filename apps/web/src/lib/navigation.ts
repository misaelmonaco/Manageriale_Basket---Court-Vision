import type { Role } from "@basket/contracts";
import {
  Bell,
  CalendarDays,
  CreditCard,
  FileText,
  History,
  Home,
  Palette,
  ReceiptText,
  Settings,
  Shield,
  Trophy,
  User,
  UserPlus,
  Users,
} from "lucide-react";

export const navigation = [
  {
    href: "/dashboard",
    label: "Panoramica",
    icon: Home,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/organizations",
    label: "Società",
    icon: Shield,
    roles: ["SUPER_ADMIN"],
  },
  {
    href: "/dashboard/settings",
    label: "Impostazioni",
    icon: Settings,
    roles: ["SUPER_ADMIN", "DIRECTOR"],
  },
  {
    href: "/dashboard/branding",
    label: "Branding",
    icon: Palette,
    roles: ["SUPER_ADMIN", "DIRECTOR"],
  },
  {
    href: "/dashboard/teams",
    label: "Squadre",
    icon: Users,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/players",
    label: "Giocatori",
    icon: Users,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/coaches",
    label: "Allenatori",
    icon: Shield,
    roles: ["SUPER_ADMIN", "DIRECTOR"],
  },
  {
    href: "/dashboard/unassigned",
    label: "Svincolati",
    icon: UserPlus,
    roles: ["SUPER_ADMIN", "DIRECTOR"],
  },
  {
    href: "/dashboard/calendar",
    label: "Calendario",
    icon: CalendarDays,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/matches",
    label: "Partite",
    icon: Trophy,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/payments",
    label: "Pagamenti",
    icon: CreditCard,
    roles: ["SUPER_ADMIN", "DIRECTOR", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/expenses",
    label: "Spese",
    icon: ReceiptText,
    roles: ["SUPER_ADMIN", "DIRECTOR"],
  },
  {
    href: "/dashboard/documents",
    label: "Documenti",
    icon: FileText,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/notifications",
    label: "Notifiche",
    icon: Bell,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
  {
    href: "/dashboard/audit-log",
    label: "Registro",
    icon: History,
    roles: ["SUPER_ADMIN", "DIRECTOR"],
  },
  {
    href: "/dashboard/profile",
    label: "Profilo",
    icon: User,
    roles: ["SUPER_ADMIN", "DIRECTOR", "COACH", "PLAYER", "PARENT"],
  },
] satisfies { href: string; label: string; icon: typeof Home; roles: Role[] }[];

export function navForRole(role: Role) {
  return navigation.filter((item) => item.roles.includes(role));
}

import http from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.DEMO_API_PORT ?? 4011);
const PREFIX = "/api/v1";

function daysFromNow(days, hour = 18, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function toBase64Doc(text) {
  return `data:text/plain;charset=utf-8;base64,${Buffer.from(text, "utf8").toString("base64")}`;
}

// ---------------------------------------------------------------------------
// Seeded in-memory store
// ---------------------------------------------------------------------------
const organizations = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Pallacanestro Virtus Demo",
    slug: "virtus-demo",
    fiscalCode: "01234567890",
    email: "info@virtusdemo.it",
    phone: "+39 051 5550192",
    subscription: "PRO",
    settings: {
      branding: {
        primaryRgb: "223, 81, 54",
        accentRgb: "214, 220, 228",
      },
    },
    createdAt: daysFromNow(-120),
    updatedAt: daysFromNow(-2),
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Basket Olimpia Demo",
    slug: "olimpia-demo",
    fiscalCode: "09876543210",
    email: "segreteria@olimpiademo.it",
    phone: "+39 02 5550144",
    subscription: "FREE",
    settings: {},
    createdAt: daysFromNow(-60),
    updatedAt: daysFromNow(-5),
  },
];

const ORG_VIRTUS = organizations[0].id;
const ORG_OLIMPIA = organizations[1].id;

const users = [
  {
    id: "u-admin",
    organizationId: null,
    username: "marco.admin",
    email: "admin@demo.courtvision.local",
    password: "DemoAdmin123!",
    firstName: "Marco",
    lastName: "Bellini",
    birthDate: "1986-03-14T00:00:00.000Z",
    role: "SUPER_ADMIN",
    isActive: true,
    emailVerifiedAt: daysFromNow(-90),
  },
  {
    id: "u-director",
    organizationId: ORG_VIRTUS,
    username: "chiara.dirigente",
    email: "dirigente@demo.courtvision.local",
    password: "DemoClub123!",
    firstName: "Chiara",
    lastName: "Ferretti",
    birthDate: "1982-09-21T00:00:00.000Z",
    role: "DIRECTOR",
    isActive: true,
    emailVerifiedAt: daysFromNow(-90),
  },
  {
    id: "u-coach-1",
    organizationId: ORG_VIRTUS,
    username: "matteo.conti",
    email: "coach@demo.courtvision.local",
    password: "DemoCoach123!",
    firstName: "Matteo",
    lastName: "Conti",
    birthDate: "1989-06-05T00:00:00.000Z",
    role: "COACH",
    isActive: true,
    emailVerifiedAt: daysFromNow(-80),
  },
  {
    id: "u-coach-2",
    organizationId: ORG_VIRTUS,
    username: "giulia.moretti",
    email: "giulia.moretti@demo.courtvision.local",
    password: "DemoCoach123!",
    firstName: "Giulia",
    lastName: "Moretti",
    birthDate: "1991-11-18T00:00:00.000Z",
    role: "COACH",
    isActive: true,
    emailVerifiedAt: daysFromNow(-75),
  },
  {
    id: "u-coach-3",
    organizationId: ORG_VIRTUS,
    username: "davide.greco",
    email: "davide.greco@demo.courtvision.local",
    password: "DemoCoach123!",
    firstName: "Davide",
    lastName: "Greco",
    birthDate: "1984-01-30T00:00:00.000Z",
    role: "COACH",
    isActive: true,
    emailVerifiedAt: daysFromNow(-70),
  },
  {
    id: "u-player-1",
    organizationId: ORG_VIRTUS,
    username: "lorenzo.rinaldi",
    email: "giocatore@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Lorenzo",
    lastName: "Rinaldi",
    birthDate: "2007-04-12T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-60),
  },
  {
    id: "u-parent-1",
    organizationId: ORG_VIRTUS,
    username: "elena.rinaldi",
    email: "genitore@demo.courtvision.local",
    password: "DemoParent123!",
    firstName: "Elena",
    lastName: "Rinaldi",
    birthDate: "1977-07-08T00:00:00.000Z",
    role: "PARENT",
    isActive: true,
    emailVerifiedAt: daysFromNow(-60),
  },
  {
    id: "u-player-2",
    organizationId: ORG_VIRTUS,
    username: "alessandro.gallo",
    email: "a.gallo@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Alessandro",
    lastName: "Gallo",
    birthDate: "2007-10-03T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-50),
  },
  {
    id: "u-player-3",
    organizationId: ORG_VIRTUS,
    username: "sofia.lombardi",
    email: "s.lombardi@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Sofia",
    lastName: "Lombardi",
    birthDate: "2008-02-22T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-50),
  },
  {
    id: "u-player-4",
    organizationId: ORG_VIRTUS,
    username: "tommaso.deluca",
    email: "t.deluca@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Tommaso",
    lastName: "De Luca",
    birthDate: "2009-05-19T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-45),
  },
  {
    id: "u-player-5",
    organizationId: ORG_VIRTUS,
    username: "federico.marino",
    email: "f.marino@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Federico",
    lastName: "Marino",
    birthDate: "2004-08-27T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-40),
  },
  {
    id: "u-player-6",
    organizationId: ORG_VIRTUS,
    username: "pietro.barbieri",
    email: "p.barbieri@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Pietro",
    lastName: "Barbieri",
    birthDate: "2003-12-11T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-40),
  },
  {
    id: "u-player-7",
    organizationId: ORG_VIRTUS,
    username: "gabriele.fontana",
    email: "g.fontana@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Gabriele",
    lastName: "Fontana",
    birthDate: "2009-01-15T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-30),
  },
  {
    id: "u-player-8",
    organizationId: ORG_VIRTUS,
    username: "niccolo.villa",
    email: "n.villa@demo.courtvision.local",
    password: "DemoPlayer123!",
    firstName: "Niccolo",
    lastName: "Villa",
    birthDate: "2008-09-09T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: daysFromNow(-10),
    mustCompleteOnboarding: false,
  },
  {
    id: "u-player-pending",
    organizationId: ORG_VIRTUS,
    username: "nuovo.atleta",
    email: null,
    password: "TempPass123!",
    firstName: "Samuele",
    lastName: "Verdi",
    birthDate: "2008-06-14T00:00:00.000Z",
    role: "PLAYER",
    isActive: true,
    emailVerifiedAt: null,
    mustCompleteOnboarding: true,
  },
];

const teams = [
  {
    id: "team-u19",
    organizationId: ORG_VIRTUS,
    name: "Under 19 Eccellenza",
    category: "Under 19",
    season: "2025/26",
  },
  {
    id: "team-u17",
    organizationId: ORG_VIRTUS,
    name: "Under 17 Gold",
    category: "Under 17",
    season: "2025/26",
  },
  {
    id: "team-seriec",
    organizationId: ORG_VIRTUS,
    name: "Serie C Unica",
    category: "Senior",
    season: "2025/26",
  },
  {
    id: "team-olimpia-u15",
    organizationId: ORG_OLIMPIA,
    name: "Under 15 Regionale",
    category: "Under 15",
    season: "2025/26",
  },
];

const coaches = [
  {
    id: "coach-1",
    organizationId: ORG_VIRTUS,
    userId: "u-coach-1",
    licenseNumber: "FIP-48210",
    assignmentStatus: "ASSIGNED",
    teamIds: ["team-u19"],
  },
  {
    id: "coach-2",
    organizationId: ORG_VIRTUS,
    userId: "u-coach-2",
    licenseNumber: "FIP-51904",
    assignmentStatus: "ASSIGNED",
    teamIds: ["team-u17"],
  },
  {
    id: "coach-3",
    organizationId: ORG_VIRTUS,
    userId: "u-coach-3",
    licenseNumber: "FIP-39012",
    assignmentStatus: "ASSIGNED",
    teamIds: ["team-seriec"],
  },
];

const players = [
  {
    id: "player-1",
    organizationId: ORG_VIRTUS,
    userId: "u-player-1",
    teamId: "team-u19",
    assignmentStatus: "ASSIGNED",
    birthDate: "2007-04-12T00:00:00.000Z",
    jerseyNumber: 7,
    medicalExpiresAt: daysFromNow(140),
    parentIds: ["u-parent-1"],
  },
  {
    id: "player-2",
    organizationId: ORG_VIRTUS,
    userId: "u-player-2",
    teamId: "team-u19",
    assignmentStatus: "ASSIGNED",
    birthDate: "2007-10-03T00:00:00.000Z",
    jerseyNumber: 11,
    medicalExpiresAt: daysFromNow(95),
    parentIds: [],
  },
  {
    id: "player-3",
    organizationId: ORG_VIRTUS,
    userId: "u-player-3",
    teamId: "team-u19",
    assignmentStatus: "ASSIGNED",
    birthDate: "2008-02-22T00:00:00.000Z",
    jerseyNumber: 4,
    medicalExpiresAt: daysFromNow(20),
    parentIds: [],
  },
  {
    id: "player-4",
    organizationId: ORG_VIRTUS,
    userId: "u-player-4",
    teamId: "team-u17",
    assignmentStatus: "ASSIGNED",
    birthDate: "2009-05-19T00:00:00.000Z",
    jerseyNumber: 23,
    medicalExpiresAt: daysFromNow(180),
    parentIds: [],
  },
  {
    id: "player-5",
    organizationId: ORG_VIRTUS,
    userId: "u-player-5",
    teamId: "team-seriec",
    assignmentStatus: "ASSIGNED",
    birthDate: "2004-08-27T00:00:00.000Z",
    jerseyNumber: 9,
    medicalExpiresAt: daysFromNow(210),
    parentIds: [],
  },
  {
    id: "player-6",
    organizationId: ORG_VIRTUS,
    userId: "u-player-6",
    teamId: "team-seriec",
    assignmentStatus: "ASSIGNED",
    birthDate: "2003-12-11T00:00:00.000Z",
    jerseyNumber: 15,
    medicalExpiresAt: daysFromNow(60),
    parentIds: [],
  },
  {
    id: "player-7",
    organizationId: ORG_VIRTUS,
    userId: "u-player-7",
    teamId: "team-u17",
    assignmentStatus: "ASSIGNED",
    birthDate: "2009-01-15T00:00:00.000Z",
    jerseyNumber: 3,
    medicalExpiresAt: daysFromNow(120),
    parentIds: [],
  },
  {
    id: "player-8",
    organizationId: ORG_VIRTUS,
    userId: "u-player-8",
    teamId: null,
    assignmentStatus: "UNASSIGNED",
    birthDate: "2008-09-09T00:00:00.000Z",
    jerseyNumber: null,
    medicalExpiresAt: daysFromNow(200),
    parentIds: [],
  },
];

const trainings = [
  {
    id: "tr-1",
    organizationId: ORG_VIRTUS,
    teamId: "team-u19",
    title: "Seduta tiro e transizione",
    startsAt: daysFromNow(1, 18, 0),
    endsAt: daysFromNow(1, 19, 45),
    location: "PalaVirtus Campo A",
    notes: "Portare doppio completino",
  },
  {
    id: "tr-2",
    organizationId: ORG_VIRTUS,
    teamId: "team-u17",
    title: "Fondamentali difensivi",
    startsAt: daysFromNow(2, 17, 30),
    endsAt: daysFromNow(2, 19, 0),
    location: "Palestra Marconi",
    notes: "Riscaldamento 15 minuti prima",
  },
  {
    id: "tr-3",
    organizationId: ORG_VIRTUS,
    teamId: "team-seriec",
    title: "Tattica 5 contro 5",
    startsAt: daysFromNow(3, 20, 30),
    endsAt: daysFromNow(3, 22, 15),
    location: "PalaVirtus Campo A",
    notes: "Sessione video prima dell'ingresso",
  },
  {
    id: "tr-4",
    organizationId: ORG_VIRTUS,
    teamId: "team-u19",
    title: "Preparazione atletica e pick & roll",
    startsAt: daysFromNow(5, 18, 0),
    endsAt: daysFromNow(5, 20, 0),
    location: "PalaVirtus Campo B",
    notes: null,
  },
  {
    id: "tr-5",
    organizationId: ORG_VIRTUS,
    teamId: "team-u17",
    title: "Partitella controllata",
    startsAt: daysFromNow(7, 17, 30),
    endsAt: daysFromNow(7, 19, 15),
    location: "Palestra Marconi",
    notes: null,
  },
  {
    id: "tr-6",
    organizationId: ORG_VIRTUS,
    teamId: "team-seriec",
    title: "Rifinitura pre-gara",
    startsAt: daysFromNow(9, 20, 0),
    endsAt: daysFromNow(9, 21, 30),
    location: "PalaVirtus Campo A",
    notes: "Tiri liberi finali",
  },
];

const matches = [
  {
    id: "m-1",
    organizationId: ORG_VIRTUS,
    homeTeamId: "team-u19",
    opponentName: "Fortitudo Giovani",
    startsAt: daysFromNow(-10, 19, 0),
    location: "PalaVirtus Campo A",
    status: "PLAYED",
    homeScore: 78,
    awayScore: 71,
  },
  {
    id: "m-2",
    organizationId: ORG_VIRTUS,
    homeTeamId: "team-seriec",
    opponentName: "Pallacanestro Modena",
    startsAt: daysFromNow(-4, 21, 0),
    location: "PalaVirtus Campo A",
    status: "PLAYED",
    homeScore: 64,
    awayScore: 69,
  },
  {
    id: "m-3",
    organizationId: ORG_VIRTUS,
    homeTeamId: "team-u19",
    opponentName: "Reggiana Academy",
    startsAt: daysFromNow(4, 18, 30),
    location: "PalaVirtus Campo A",
    status: "SCHEDULED",
    homeScore: null,
    awayScore: null,
  },
  {
    id: "m-4",
    organizationId: ORG_VIRTUS,
    homeTeamId: "team-u17",
    opponentName: "Basket Rimini",
    startsAt: daysFromNow(6, 16, 0),
    location: "Palestra Marconi",
    status: "SCHEDULED",
    homeScore: null,
    awayScore: null,
  },
  {
    id: "m-5",
    organizationId: ORG_VIRTUS,
    homeTeamId: "team-seriec",
    opponentName: "Ferrara 2018",
    startsAt: daysFromNow(11, 21, 0),
    location: "PalaVirtus Campo A",
    status: "SCHEDULED",
    homeScore: null,
    awayScore: null,
  },
  {
    id: "m-6",
    organizationId: ORG_VIRTUS,
    homeTeamId: "team-u17",
    opponentName: "Imola Basket",
    startsAt: daysFromNow(14, 17, 0),
    location: "Palestra Marconi",
    status: "CANCELLED",
    homeScore: null,
    awayScore: null,
  },
];

const payments = [
  {
    id: "pay-1",
    organizationId: ORG_VIRTUS,
    playerId: "player-1",
    description: "Quota iscrizione stagione 2025/26",
    amountCents: 18000,
    dueDate: daysFromNow(-40),
    paidAt: daysFromNow(-42),
    status: "PAID",
  },
  {
    id: "pay-2",
    organizationId: ORG_VIRTUS,
    playerId: "player-1",
    description: "Rata trimestrale Q2",
    amountCents: 12000,
    dueDate: daysFromNow(10),
    paidAt: null,
    status: "DUE",
  },
  {
    id: "pay-3",
    organizationId: ORG_VIRTUS,
    playerId: "player-2",
    description: "Rata trimestrale Q2",
    amountCents: 12000,
    dueDate: daysFromNow(-7),
    paidAt: null,
    status: "DUE",
  },
  {
    id: "pay-4",
    organizationId: ORG_VIRTUS,
    playerId: "player-3",
    description: "Quota iscrizione stagione 2025/26",
    amountCents: 18000,
    dueDate: daysFromNow(-30),
    paidAt: daysFromNow(-29),
    status: "PAID",
  },
  {
    id: "pay-5",
    organizationId: ORG_VIRTUS,
    playerId: "player-4",
    description: "Kit gara e borsa societaria",
    amountCents: 7500,
    dueDate: daysFromNow(14),
    paidAt: null,
    status: "DUE",
  },
  {
    id: "pay-6",
    organizationId: ORG_VIRTUS,
    playerId: "player-5",
    description: "Quota tesseramento Senior",
    amountCents: 20000,
    dueDate: daysFromNow(-20),
    paidAt: daysFromNow(-18),
    status: "PAID",
  },
  {
    id: "pay-7",
    organizationId: ORG_VIRTUS,
    playerId: "player-6",
    description: "Rata mensile dicembre",
    amountCents: 6000,
    dueDate: daysFromNow(-3),
    paidAt: null,
    status: "DUE",
  },
  {
    id: "pay-8",
    organizationId: ORG_VIRTUS,
    playerId: "player-7",
    description: "Quota iscrizione stagione 2025/26",
    amountCents: 18000,
    dueDate: daysFromNow(20),
    paidAt: null,
    status: "DUE",
  },
];

const expenses = [
  {
    id: "exp-1",
    organizationId: ORG_VIRTUS,
    category: "Impianti",
    vendor: "Comune di Bologna - Gestione Palestre",
    amountCents: 85000,
    spentAt: daysFromNow(-15),
    notes: "Canone mensile PalaVirtus",
  },
  {
    id: "exp-2",
    organizationId: ORG_VIRTUS,
    category: "Abbigliamento",
    vendor: "Errea Sport",
    amountCents: 42000,
    spentAt: daysFromNow(-28),
    notes: "Set complete divise U19",
  },
  {
    id: "exp-3",
    organizationId: ORG_VIRTUS,
    category: "Tesseramenti",
    vendor: "FIP Emilia-Romagna",
    amountCents: 31500,
    spentAt: daysFromNow(-45),
    notes: "Rinnovo atleti e staff",
  },
  {
    id: "exp-4",
    organizationId: ORG_VIRTUS,
    category: "Materiale tecnico",
    vendor: "Molten Italia",
    amountCents: 14500,
    spentAt: daysFromNow(-8),
    notes: "5 palloni ufficiali BG4500",
  },
];

const documents = [
  {
    id: "doc-1",
    organizationId: ORG_VIRTUS,
    name: "Regolamento interno 2025-26.txt",
    mimeType: "text/plain",
    storageKey: toBase64Doc(
      "CourtVision Demo - Regolamento Interno\n1. Puntualità agli allenamenti: almeno 15 minuti prima.\n2. Certificato medico agonistico obbligatorio.\n3. Comunicazione assenze allo staff tecnico.",
    ),
    audience: "ALL",
    uploadedById: "u-director",
    createdAt: daysFromNow(-25),
  },
  {
    id: "doc-2",
    organizationId: ORG_VIRTUS,
    name: "Modulo visita medica sportiva.txt",
    mimeType: "text/plain",
    storageKey: toBase64Doc(
      "CourtVision Demo - Richiesta Visita Medica Agonistica\nCompilare i dati anagrafici dell'atleta e consegnare in segreteria.",
    ),
    audience: "PLAYERS",
    uploadedById: "u-director",
    createdAt: daysFromNow(-12),
  },
  {
    id: "doc-3",
    organizationId: ORG_VIRTUS,
    name: "Piano esercizi U19.txt",
    mimeType: "text/plain",
    storageKey: toBase64Doc(
      "CourtVision Demo - Microciclo U19\nLun: Transizione\nMer: Pick & Roll e letture\nVen: Tiro e difesa sul lato debole",
    ),
    audience: "COACHES",
    uploadedById: "u-director",
    createdAt: daysFromNow(-5),
  },
];

// token -> userId
const accessTokens = new Map();
const refreshTokens = new Map();
const onboardingTokens = new Map();
const notifications = [];
const auditLog = [];
/** Answers by training id, then by player id. */
const attendances = new Map();
const emailVerificationTokens = new Map();

players.push({
  id: "player-pending",
  organizationId: ORG_VIRTUS,
  userId: "u-player-pending",
  teamId: "team-u17",
  assignmentStatus: "ASSIGNED",
  birthDate: "2008-06-14T00:00:00.000Z",
  jerseyNumber: 24,
  medicalExpiresAt: null,
  parentIds: [],
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function sendJson(res, status, data, origin) {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type,Authorization,x-organization-id,x-organization-slug",
  };
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        resolve({});
      }
    });
  });
}

function paginate(items, url) {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") ?? 25)),
  );
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

/** Keeps only the events starting in [from, to), like the real API. */
function inRange(items, url) {
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  return items.filter((item) => {
    const start = new Date(item.startsAt);
    return (!from || start >= new Date(from)) && (!to || start < new Date(to));
  });
}

function findUser(id) {
  return users.find((u) => u.id === id) ?? null;
}

function findOrg(id) {
  return organizations.find((o) => o.id === id) ?? null;
}

function findTeam(id) {
  return teams.find((t) => t.id === id) ?? null;
}

function safeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    organizationId: u.organizationId,
    username: u.username,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    birthDate: u.birthDate,
    role: u.role,
    isActive: u.isActive,
    emailVerifiedAt: u.emailVerifiedAt ?? null,
    mustCompleteOnboarding: Boolean(u.mustCompleteOnboarding),
  };
}

function serializeTeam(t) {
  return {
    ...t,
    _count: {
      players: players.filter((p) => p.teamId === t.id).length,
      coaches: coaches.filter((c) => c.teamIds.includes(t.id)).length,
      trainings: trainings.filter((tr) => tr.teamId === t.id).length,
      homeMatches: matches.filter((m) => m.homeTeamId === t.id).length,
    },
  };
}

/** What a coach, or another family, may see of a player in the team page. */
function limitPlayer(p, user) {
  const player = serializePlayer(p, true);
  if (user.role === "COACH") return { ...player, payments: undefined };
  const isOwn = user.role === "PARENT" ? p.parentIds.includes(user.id) : p.userId === user.id;
  if (!["PARENT", "PLAYER"].includes(user.role) || isOwn) return player;
  return {
    ...player,
    birthDate: null,
    medicalExpiresAt: null,
    user: player.user && { ...player.user, email: null, birthDate: null },
    parents: [],
    payments: [],
  };
}

/** Deleting a profile also deletes its login. */
function removeProfile(list, id) {
  const idx = list.findIndex((item) => item.id === id);
  if (idx < 0) return;
  const [profile] = list.splice(idx, 1);
  const userIdx = users.findIndex((u) => u.id === profile.userId);
  if (userIdx >= 0) users.splice(userIdx, 1);
}

function serializePlayer(p, includePayments = false) {
  const u = findUser(p.userId);
  const t = p.teamId ? findTeam(p.teamId) : null;
  const org = p.organizationId ? findOrg(p.organizationId) : null;
  return {
    id: p.id,
    organizationId: p.organizationId,
    userId: p.userId,
    teamId: p.teamId,
    assignmentStatus: p.assignmentStatus,
    birthDate: p.birthDate,
    jerseyNumber: p.jerseyNumber,
    medicalExpiresAt: p.medicalExpiresAt,
    user: u
      ? {
          id: u.id,
          username: u.username,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          birthDate: u.birthDate,
          isActive: u.isActive,
          emailVerifiedAt: u.emailVerifiedAt ?? null,
          mustCompleteOnboarding: Boolean(u.mustCompleteOnboarding),
        }
      : null,
    organization: org ? { id: org.id, name: org.name, slug: org.slug } : null,
    team: t ? { id: t.id, name: t.name, category: t.category, season: t.season } : null,
    parents: p.parentIds
      .map((pid) => findUser(pid))
      .filter(Boolean)
      .map((parent) => ({
        parentId: parent.id,
        parent: {
          id: parent.id,
          firstName: parent.firstName,
          lastName: parent.lastName,
          email: parent.email,
        },
      })),
    ...(includePayments
      ? {
          payments: payments
            .filter((pay) => pay.playerId === p.id)
            .sort((a, b) => new Date(b.dueDate) - new Date(a.dueDate)),
        }
      : {}),
  };
}

function serializeCoach(c) {
  const u = findUser(c.userId);
  return {
    id: c.id,
    organizationId: c.organizationId,
    userId: c.userId,
    licenseNumber: c.licenseNumber,
    assignmentStatus: c.assignmentStatus,
    user: u
      ? {
          id: u.id,
          username: u.username,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          emailVerifiedAt: u.emailVerifiedAt ?? null,
          mustCompleteOnboarding: Boolean(u.mustCompleteOnboarding),
        }
      : null,
    teams: c.teamIds
      .map((tid) => findTeam(tid))
      .filter(Boolean)
      .map((team) => ({ teamId: team.id, coachId: c.id, team })),
  };
}

function serializeTraining(tr) {
  const t = findTeam(tr.teamId);
  return {
    ...tr,
    team: t ? { id: t.id, name: t.name, season: t.season } : { id: tr.teamId, name: "-", season: "" },
  };
}

function trainingFor(tr, user) {
  const training = serializeTraining(tr);
  const answers = attendances.get(tr.id) ?? new Map();
  if (user.role === "PARENT") return training;
  if (user.role === "PLAYER") {
    const own = players.find((p) => p.userId === user.id);
    return { ...training, myAttendance: answers.get(own?.id) ?? null };
  }
  const present = [...answers.values()].filter((status) => status === "PRESENT").length;
  const pending = players.filter((p) => p.teamId === tr.teamId && !answers.has(p.id)).length;
  return { ...training, attendance: { present, absent: answers.size - present, pending } };
}

function trainingNotice(tr) {
  const when = new Date(tr.startsAt).toLocaleString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  });
  return {
    title: `Nuovo allenamento: ${tr.title}`,
    body: `${when}, ${tr.location}. Indica nel calendario se sarai presente o assente.`,
  };
}

/** Training notices reach only the players and coaches of that team. */
function receivesNotice(n, user) {
  if (n.userId) return n.userId === user.id;
  if (!n.trainingId) return true;
  const teamId = trainings.find((t) => t.id === n.trainingId)?.teamId;
  return (
    players.some((p) => p.userId === user.id && p.teamId === teamId) ||
    coaches.some((c) => c.userId === user.id && c.teamIds.includes(teamId))
  );
}

function serializeMatch(m) {
  const t = findTeam(m.homeTeamId);
  return {
    ...m,
    homeTeam: t ? { id: t.id, name: t.name, season: t.season } : { id: m.homeTeamId, name: "-", season: "" },
  };
}

function serializePayment(pay) {
  const p = players.find((item) => item.id === pay.playerId);
  return {
    ...pay,
    player: p ? serializePlayer(p) : { id: pay.playerId, user: null },
  };
}

function serializeDocument(doc) {
  const u = findUser(doc.uploadedById);
  return {
    id: doc.id,
    name: doc.name,
    mimeType: doc.mimeType,
    audience: doc.audience,
    createdAt: doc.createdAt,
    uploadedBy: u
      ? {
          id: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          role: u.role,
        }
      : {
          id: doc.uploadedById,
          firstName: "Utente",
          lastName: "",
          email: "",
          role: "DIRECTOR",
        },
  };
}

function issueSession(user) {
  const acc = `demo_acc_${randomUUID()}`;
  const ref = `demo_ref_${randomUUID()}`;
  accessTokens.set(acc, user.id);
  refreshTokens.set(ref, user.id);
  return {
    requiresOnboarding: false,
    accessToken: acc,
    refreshToken: ref,
    user: {
      id: user.id,
      organizationId: user.organizationId,
      username: user.username ?? null,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
    },
  };
}

function authenticate(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  const userId = accessTokens.get(token);
  return userId ? findUser(userId) : null;
}

function resolveOrgId(user, req, bodyOrgSlug) {
  if (user.role !== "SUPER_ADMIN") return user.organizationId;
  const slug = bodyOrgSlug || req.headers["x-organization-slug"];
  if (slug) {
    const bySlug = organizations.find((o) => o.slug === slug);
    if (bySlug) return bySlug.id;
  }
  const headerId = req.headers["x-organization-id"];
  if (headerId && findOrg(headerId)) return headerId;
  return ORG_VIRTUS;
}

function orgSummary(org) {
  return {
    ...org,
    _count: {
      users: users.filter((u) => u.organizationId === org.id).length,
      teams: teams.filter((t) => t.organizationId === org.id).length,
      players: players.filter((p) => p.organizationId === org.id).length,
      coaches: coaches.filter((c) => c.organizationId === org.id).length,
      matches: matches.filter((m) => m.organizationId === org.id).length,
      payments: payments.filter((p) => p.organizationId === org.id).length,
    },
  };
}

// ---------------------------------------------------------------------------
// HTTP Server
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": origin || "*",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type,Authorization,x-organization-id,x-organization-slug",
    });
    res.end();
    return;
  }

  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const path = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : url.pathname;
  const method = req.method ?? "GET";

  // Health
  if (path === "/health" && method === "GET") {
    return sendJson(res, 200, { status: "ok", mode: "demo-in-memory" }, origin);
  }
  if (path === "/health/ready" && method === "GET") {
    return sendJson(
      res,
      200,
      {
        status: "ok",
        database: "ok (in-memory demo)",
        mailProvider: "none",
        emailVerificationRequired: false,
        environment: "demo",
      },
      origin,
    );
  }

  // Auth (public)
  if (path === "/auth/login" && method === "POST") {
    const body = await readBody(req);
    const identifier = String(body.identifier ?? body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!identifier) {
      return sendJson(res, 400, { message: "Inserisci email o username." }, origin);
    }
    const user = users.find(
      (u) =>
        (u.email && u.email.toLowerCase() === identifier) ||
        (u.username && u.username.toLowerCase() === identifier),
    );
    if (!user || !user.isActive || user.password !== password) {
      return sendJson(res, 401, { message: "Credenziali non valide." }, origin);
    }
    if (user.mustCompleteOnboarding) {
      const onboardingToken = `demo_onb_${randomUUID()}`;
      onboardingTokens.set(onboardingToken, user.id);
      return sendJson(
        res,
        200,
        {
          requiresOnboarding: true,
          onboardingToken,
          user: {
            id: user.id,
            organizationId: user.organizationId,
            username: user.username ?? null,
            email: user.email ?? null,
            role: user.role,
            firstName: user.firstName,
            lastName: user.lastName,
          },
        },
        origin,
      );
    }
    if (!user.emailVerifiedAt) {
      return sendJson(
        res,
        401,
        { message: "Email not verified. Controlla la tua casella o conferma il link." },
        origin,
      );
    }
    return sendJson(res, 200, issueSession(user), origin);
  }

  if (path === "/auth/complete-onboarding" && method === "POST") {
    const body = await readBody(req);
    const token = String(body.onboardingToken ?? "");
    const userId = onboardingTokens.get(token);
    if (!userId) {
      return sendJson(
        res,
        401,
        { message: "Sessione di primo accesso scaduta. Effettua nuovamente il login." },
        origin,
      );
    }
    const user = findUser(userId);
    if (!user || !user.isActive) {
      return sendJson(res, 401, { message: "Credenziali non valide." }, origin);
    }
    if (!user.mustCompleteOnboarding) {
      return sendJson(
        res,
        400,
        { message: "Iscrizione già completata. Effettua il login." },
        origin,
      );
    }

    const username = String(body.username ?? "").trim().toLowerCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) {
      return sendJson(res, 400, { message: "Username non valido." }, origin);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { message: "Email non valida." }, origin);
    }
    if (password.length < 8) {
      return sendJson(res, 400, { message: "La password deve contenere almeno 8 caratteri." }, origin);
    }
    if (password === user.password) {
      return sendJson(
        res,
        400,
        { message: "La nuova password deve essere diversa da quella temporanea." },
        origin,
      );
    }
    const conflict = users.find(
      (u) =>
        u.id !== user.id &&
        ((u.email && u.email.toLowerCase() === email) ||
          (u.username && u.username.toLowerCase() === username)),
    );
    if (conflict?.email && conflict.email.toLowerCase() === email) {
      return sendJson(
        res,
        409,
        { message: "Esiste già un account registrato con questa email." },
        origin,
      );
    }
    if (conflict?.username && conflict.username.toLowerCase() === username) {
      return sendJson(res, 409, { message: "Questo username è già in uso." }, origin);
    }

    user.username = username;
    user.email = email;
    user.password = password;
    user.mustCompleteOnboarding = false;
    user.emailVerifiedAt = null;
    onboardingTokens.delete(token);

    const demoVerifyToken = `demo_verify_${randomUUID()}`;
    emailVerificationTokens.set(demoVerifyToken, user.id);

    return sendJson(
      res,
      200,
      {
        success: true,
        requiresEmailVerification: true,
        emailVerificationSent: true,
        email,
        username,
        demoVerifyToken,
      },
      origin,
    );
  }

  if (path === "/auth/refresh" && method === "POST") {
    const body = await readBody(req);
    const oldToken = String(body.refreshToken ?? "");
    const userId = refreshTokens.get(oldToken);
    if (!userId) return sendJson(res, 401, { message: "Sessione scaduta." }, origin);
    refreshTokens.delete(oldToken);
    return sendJson(res, 200, issueSession(findUser(userId)), origin);
  }

  if (path === "/auth/logout" && method === "POST") {
    const body = await readBody(req);
    if (body.refreshToken) refreshTokens.delete(body.refreshToken);
    const auth = req.headers.authorization;
    if (auth?.startsWith("Bearer ")) accessTokens.delete(auth.slice(7).trim());
    return sendJson(res, 200, { success: true }, origin);
  }

  if (path === "/auth/forgot-password" && method === "POST") {
    return sendJson(res, 200, { success: true }, origin);
  }
  if (path === "/auth/reset-password" && method === "POST") {
    return sendJson(res, 200, { success: true }, origin);
  }
  if (path === "/auth/resend-verification" && method === "POST") {
    return sendJson(res, 200, { success: true }, origin);
  }
  if (path === "/auth/verify-email" && method === "GET") {
    const token = String(url.searchParams.get("token") ?? "");
    const userId = emailVerificationTokens.get(token);
    if (!userId) {
      return sendJson(res, 403, { message: "Verification link is invalid or expired." }, origin);
    }
    const target = findUser(userId);
    if (!target) {
      return sendJson(res, 403, { message: "Verification link is invalid or expired." }, origin);
    }
    target.emailVerifiedAt = target.emailVerifiedAt ?? new Date().toISOString();
    emailVerificationTokens.delete(token);
    return sendJson(res, 200, { success: true }, origin);
  }
  if (path === "/auth/register" && method === "POST") {
    const body = await readBody(req);
    const role = body.role;
    if (role !== "DIRECTOR" && role !== "PLAYER" && role !== "COACH") {
      return sendJson(
        res,
        403,
        { message: "Registrazione pubblica non disponibile per questo ruolo." },
        origin,
      );
    }
    const username = String(body.username ?? "").trim().toLowerCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!username || !email || String(body.password ?? "").length < 8) {
      return sendJson(
        res,
        400,
        { message: "Username, email e password (min 8 caratteri) sono obbligatori." },
        origin,
      );
    }
    const existing = users.find(
      (u) =>
        (u.email && u.email.toLowerCase() === email) ||
        (u.username && u.username.toLowerCase() === username),
    );
    if (existing?.email && existing.email.toLowerCase() === email) {
      return sendJson(res, 409, { message: "A user with this email already exists." }, origin);
    }
    if (existing?.username && existing.username.toLowerCase() === username) {
      return sendJson(res, 409, { message: "A user with this username already exists." }, origin);
    }
    const requestedSlug = String(body.organizationSlug ?? "").trim();
    const matchedOrg = requestedSlug
      ? organizations.find((o) => o.slug === requestedSlug) ?? null
      : null;
    if (role === "DIRECTOR" && matchedOrg) {
      return sendJson(
        res,
        409,
        { message: "Esiste già una società con questo slug. Scegline un altro." },
        origin,
      );
    }
    const assignedOrg = role === "DIRECTOR" ? organizations[0] : null;
    const id = `u-${randomUUID()}`;
    const newUser = {
      id,
      organizationId: assignedOrg?.id ?? null,
      username,
      email,
      password: String(body.password),
      firstName: body.firstName || username,
      lastName: body.lastName || "",
      birthDate: body.birthDate || "2000-01-01T00:00:00.000Z",
      role,
      isActive: true,
      emailVerifiedAt: new Date().toISOString(),
      mustCompleteOnboarding: false,
    };
    users.push(newUser);
    if (role === "PLAYER") {
      players.push({
        id: `player-${randomUUID()}`,
        organizationId: null,
        userId: id,
        teamId: null,
        assignmentStatus: "UNASSIGNED",
        birthDate: newUser.birthDate,
        jerseyNumber:
          body.jerseyNumber !== undefined && body.jerseyNumber !== null
            ? Number(body.jerseyNumber)
            : null,
        medicalExpiresAt: null,
        parentIds: [],
      });
    } else if (role === "COACH") {
      coaches.push({
        id: `coach-${randomUUID()}`,
        organizationId: null,
        userId: id,
        licenseNumber: body.licenseNumber ?? null,
        assignmentStatus: "UNASSIGNED",
        teamIds: [],
      });
    }
    return sendJson(
      res,
      201,
      {
        success: true,
        requiresEmailVerification: false,
        emailVerificationSent: false,
        email: newUser.email,
        profileAssignment: {
          assignedToOrganization: Boolean(assignedOrg),
          assignmentStatus: assignedOrg ? "ASSIGNED" : "UNASSIGNED",
          organizationSlug: assignedOrg?.slug ?? null,
        },
      },
      origin,
    );
  }

  // Protected routes
  const user = authenticate(req);
  if (!user) return sendJson(res, 401, { message: "Non autorizzato." }, origin);

  // Audit log
  if (method !== "GET") {
    const entry = {
      id: `audit-${randomUUID()}`,
      organizationId: resolveOrgId(user, req),
      userId: user.id,
      userName: `${user.firstName} ${user.lastName}`.trim(),
      role: user.role,
      method,
      path: `/api/v1${path}`,
      createdAt: new Date().toISOString(),
    };
    res.on("finish", () => {
      if (res.statusCode < 400) auditLog.unshift(entry);
    });
  }
  if (path === "/audit-log" && method === "GET") {
    if (!["SUPER_ADMIN", "DIRECTOR"].includes(user.role)) {
      return sendJson(res, 403, { message: "Operazione non consentita." }, origin);
    }
    const orgId = resolveOrgId(user, req);
    return sendJson(res, 200, paginate(auditLog.filter((entry) => entry.organizationId === orgId), url), origin);
  }

  if (path === "/auth/me" && method === "GET") {
    const org = user.organizationId ? findOrg(user.organizationId) : null;
    return sendJson(
      res,
      200,
      {
        ...safeUser(user),
        organization: org ? { name: org.name, slug: org.slug } : null,
      },
      origin,
    );
  }

  if (path === "/auth/password" && method === "PATCH") {
    const body = await readBody(req);
    if (body.currentPassword !== user.password) {
      return sendJson(res, 401, { message: "Password attuale errata." }, origin);
    }
    user.password = String(body.password);
    return sendJson(res, 200, { success: true }, origin);
  }

  const userPwdMatch = path.match(/^\/auth\/users\/([^/]+)\/password$/);
  if (userPwdMatch && method === "PATCH") {
    const target = findUser(userPwdMatch[1]);
    if (!target) return sendJson(res, 404, { message: "Utente non trovato." }, origin);
    const body = await readBody(req);
    target.password = String(body.password);
    return sendJson(res, 200, { success: true }, origin);
  }

  // Overview
  if (path === "/overview" && method === "GET") {
    if (user.role === "SUPER_ADMIN") {
      return sendJson(
        res,
        200,
        {
          role: "SUPER_ADMIN",
          totals: { organizations: organizations.length },
          organizations: organizations.map(orgSummary),
        },
        origin,
      );
    }
    const orgId = resolveOrgId(user, req);
    const orgMatches = matches.filter((m) => m.organizationId === orgId).map(serializeMatch);
    const orgTrainings = trainings.filter((t) => t.organizationId === orgId).map(serializeTraining);
    const orgPayments = payments.filter((p) => p.organizationId === orgId);
    const orgExpenses = expenses.filter((e) => e.organizationId === orgId);
    const orgPlayers = players.filter((p) => p.organizationId === orgId);

    if (user.role === "DIRECTOR") {
      const received = orgPayments.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amountCents, 0);
      const pending = orgPayments.filter((p) => p.status !== "PAID" && p.status !== "CANCELLED").reduce((s, p) => s + p.amountCents, 0);
      const duePlayerIds = new Set(orgPayments.filter((p) => p.status === "DUE" || p.status === "OVERDUE").map((p) => p.playerId));
      return sendJson(
        res,
        200,
        {
          role: "DIRECTOR",
          totals: {
            totalPlayers: orgPlayers.length,
            playersWithDuePayments: duePlayerIds.size,
            matches: orgMatches.filter((m) => m.status === "SCHEDULED").length,
            trainings: orgTrainings.length,
            paymentAmountCents: received + pending,
            receivedPaymentAmountCents: received,
            pendingPaymentAmountCents: pending,
            expenseAmountCents: orgExpenses.reduce((s, e) => s + e.amountCents, 0),
          },
          matches: orgMatches.slice(0, 5),
          trainings: orgTrainings.slice(0, 5),
        },
        origin,
      );
    }

    if (user.role === "COACH") {
      return sendJson(
        res,
        200,
        {
          role: "COACH",
          totals: { trainings: orgTrainings.length, matches: orgMatches.length },
          trainings: orgTrainings.slice(0, 5),
          matches: orgMatches.slice(0, 5),
        },
        origin,
      );
    }

    const ownPlayers = players.filter((p) =>
      user.role === "PARENT" ? p.parentIds.includes(user.id) : p.userId === user.id,
    );
    const ownPlayerIds = ownPlayers.map((p) => p.id);
    const ownTeamIds = ownPlayers.map((p) => p.teamId).filter(Boolean);
    const isUpcoming = (event) => new Date(event.startsAt) >= new Date();
    const ownTrainings = orgTrainings.filter((t) => ownTeamIds.includes(t.teamId) && isUpcoming(t)).slice(0, 8);
    const ownMatches = orgMatches.filter((m) => ownTeamIds.includes(m.homeTeamId) && isUpcoming(m)).slice(0, 8);
    const ownPayments = orgPayments.filter((p) => ownPlayerIds.includes(p.playerId));
    return sendJson(
      res,
      200,
      {
        role: user.role,
        totals: {
          trainings: ownTrainings.length,
          matches: ownMatches.length,
          payments: ownPayments.length,
        },
        trainings: ownTrainings,
        matches: ownMatches,
        payments: ownPayments.filter((p) => p.status !== "PAID"),
      },
      origin,
    );
  }

  // Organizations
  if (path === "/organizations" && method === "GET") {
    return sendJson(res, 200, paginate(organizations.map(orgSummary), url), origin);
  }
  if (path === "/organizations" && method === "POST") {
    const body = await readBody(req);
    const org = {
      id: randomUUID(),
      name: String(body.name ?? "Nuova Società"),
      slug: String(body.slug ?? `club-${Date.now()}`),
      fiscalCode: null,
      email: body.email ?? null,
      phone: body.phone ?? null,
      subscription: body.subscription ?? "FREE",
      settings: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    organizations.push(org);
    return sendJson(res, 201, orgSummary(org), origin);
  }
  const orgBrandingMatch = path.match(/^\/organizations\/([^/]+)\/branding$/);
  if (orgBrandingMatch && method === "GET") {
    const org = findOrg(orgBrandingMatch[1]);
    if (!org) return sendJson(res, 404, { message: "Società non trovata." }, origin);
    return sendJson(res, 200, { id: org.id, name: org.name, slug: org.slug, settings: org.settings }, origin);
  }
  const orgSettingsMatch = path.match(/^\/organizations\/([^/]+)\/settings$/);
  if (orgSettingsMatch && method === "PATCH") {
    const org = findOrg(orgSettingsMatch[1]);
    if (!org) return sendJson(res, 404, { message: "Società non trovata." }, origin);
    const body = await readBody(req);
    org.settings = { ...org.settings, ...body };
    return sendJson(res, 200, org, origin);
  }
  const orgIdMatch = path.match(/^\/organizations\/([^/]+)$/);
  if (orgIdMatch && method === "GET") {
    const org = findOrg(orgIdMatch[1]);
    if (!org) return sendJson(res, 404, { message: "Società non trovata." }, origin);
    const directors = users.filter((u) => u.organizationId === org.id && u.role === "DIRECTOR").map(safeUser);
    return sendJson(
      res,
      200,
      {
        ...orgSummary(org),
        users: directors,
        teams: teams.filter((t) => t.organizationId === org.id).map(serializeTeam),
      },
      origin,
    );
  }
  if (orgIdMatch && method === "DELETE") {
    const idx = organizations.findIndex((o) => o.id === orgIdMatch[1]);
    if (idx >= 0) organizations.splice(idx, 1);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Teams
  if (path === "/teams" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    let orgTeams = teams.filter((t) => t.organizationId === orgId);
    if (user.role === "PARENT") {
      const allowedTeamIds = new Set(
        players
          .filter((p) => p.organizationId === orgId && p.parentIds.includes(user.id) && p.teamId)
          .map((p) => p.teamId),
      );
      orgTeams = orgTeams.filter((t) => allowedTeamIds.has(t.id));
    } else if (user.role === "PLAYER") {
      const allowedTeamIds = new Set(
        players
          .filter((p) => p.organizationId === orgId && p.userId === user.id && p.teamId)
          .map((p) => p.teamId),
      );
      orgTeams = orgTeams.filter((t) => allowedTeamIds.has(t.id));
    }
    return sendJson(
      res,
      200,
      paginate(orgTeams.map(serializeTeam), url),
      origin,
    );
  }
  if (path === "/teams" && method === "POST") {
    const body = await readBody(req);
    const team = {
      id: `team-${randomUUID()}`,
      organizationId: resolveOrgId(user, req, body.organizationSlug),
      name: String(body.name ?? "Nuova Squadra"),
      category: String(body.category ?? "Open"),
      season: String(body.season ?? "2025/26"),
    };
    teams.push(team);
    return sendJson(res, 201, serializeTeam(team), origin);
  }
  const teamIdMatch = path.match(/^\/teams\/([^/]+)$/);
  if (teamIdMatch && method === "GET") {
    const team = findTeam(teamIdMatch[1]);
    if (!team) return sendJson(res, 404, { message: "Squadra non trovata." }, origin);
    if (user.role === "PARENT") {
      const allowedTeamIds = new Set(
        players
          .filter((p) => p.organizationId === team.organizationId && p.parentIds.includes(user.id) && p.teamId)
          .map((p) => p.teamId),
      );
      if (!allowedTeamIds.has(team.id)) {
        return sendJson(
          res,
          403,
          { message: "Puoi visualizzare solo la squadra in cui gioca tuo figlio." },
          origin,
        );
      }
    } else if (user.role === "PLAYER") {
      const allowedTeamIds = new Set(
        players
          .filter((p) => p.organizationId === team.organizationId && p.userId === user.id && p.teamId)
          .map((p) => p.teamId),
      );
      if (!allowedTeamIds.has(team.id)) {
        return sendJson(
          res,
          403,
          { message: "Puoi visualizzare solo la tua squadra." },
          origin,
        );
      }
    }
    const org = findOrg(team.organizationId);
    return sendJson(
      res,
      200,
      {
        ...serializeTeam(team),
        organization: { name: org?.name ?? "", slug: org?.slug ?? "" },
        players: players
          .filter((p) => p.teamId === team.id)
          .map((p) => limitPlayer(p, user)),
        coaches: coaches
          .filter((c) => c.teamIds.includes(team.id))
          .map((c) => ({ coach: serializeCoach(c) })),
      },
      origin,
    );
  }
  if (teamIdMatch && method === "PATCH") {
    const team = findTeam(teamIdMatch[1]);
    if (!team) return sendJson(res, 404, { message: "Squadra non trovata." }, origin);
    const body = await readBody(req);
    if (body.name !== undefined) team.name = body.name;
    if (body.category !== undefined) team.category = body.category;
    if (body.season !== undefined) team.season = body.season;
    return sendJson(res, 200, serializeTeam(team), origin);
  }
  if (teamIdMatch && method === "DELETE") {
    const idx = teams.findIndex((t) => t.id === teamIdMatch[1]);
    if (idx >= 0) teams.splice(idx, 1);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Players
  if (path === "/players" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    let orgPlayers = players.filter((p) => p.organizationId === orgId);
    if (user.role === "PLAYER") {
      orgPlayers = orgPlayers.filter((p) => p.userId === user.id);
    } else if (user.role === "PARENT") {
      orgPlayers = orgPlayers.filter((p) => p.parentIds.includes(user.id));
    }
    return sendJson(
      res,
      200,
      paginate(orgPlayers.map((p) => serializePlayer(p)), url),
      origin,
    );
  }
  if (path === "/players" && method === "POST") {
    if (user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
      return sendJson(res, 403, { message: "Solo il dirigente può creare nuovi giocatori." }, origin);
    }
    const body = await readBody(req);
    const orgId = resolveOrgId(user, req, body.organizationSlug);
    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const firstName = String(body.firstName ?? "").trim();
    if (!username || password.length < 8 || !firstName) {
      return sendJson(
        res,
        400,
        { message: "Nome, username e password temporanea (min 8 caratteri) sono obbligatori." },
        origin,
      );
    }
    if (users.some((u) => u.username && u.username.toLowerCase() === username)) {
      return sendJson(res, 409, { message: "Questo username è già in uso." }, origin);
    }
    const uid = `u-${randomUUID()}`;
    users.push({
      id: uid,
      organizationId: orgId,
      username,
      email: null,
      password,
      firstName,
      lastName: String(body.lastName ?? "").trim(),
      birthDate: body.birthDate ?? "2008-01-01T00:00:00.000Z",
      role: "PLAYER",
      isActive: true,
      emailVerifiedAt: null,
      mustCompleteOnboarding: true,
    });
    const player = {
      id: `player-${randomUUID()}`,
      organizationId: orgId,
      userId: uid,
      teamId: body.teamId || null,
      assignmentStatus: body.teamId ? "ASSIGNED" : "UNASSIGNED",
      birthDate: body.birthDate ? new Date(body.birthDate).toISOString() : "2008-01-01T00:00:00.000Z",
      jerseyNumber: body.jerseyNumber !== undefined ? Number(body.jerseyNumber) : null,
      medicalExpiresAt: null,
      parentIds: [],
    };
    players.push(player);
    return sendJson(res, 201, serializePlayer(player), origin);
  }
  const isManager = user.role === "DIRECTOR" || user.role === "SUPER_ADMIN";
  if (path === "/players/parents" && method === "GET" && isManager) {
    const orgId = resolveOrgId(user, req);
    return sendJson(
      res,
      200,
      users.filter((u) => u.role === "PARENT" && u.organizationId === orgId).map(safeUser),
      origin,
    );
  }
  const parentsMatch = path.match(/^\/players\/([^/]+)\/parents(?:\/([^/]+))?$/);
  if (parentsMatch && isManager) {
    const player = players.find((p) => p.id === parentsMatch[1]);
    if (!player) return sendJson(res, 404, { message: "Giocatore non trovato." }, origin);
    if (method === "DELETE") {
      player.parentIds = player.parentIds.filter((id) => id !== parentsMatch[2]);
      return sendJson(res, 200, { success: true }, origin);
    }
    if (method === "POST") {
      const body = await readBody(req);
      let parentId = body.parentId;
      if (!parentId) {
        const username = String(body.username ?? "").trim().toLowerCase();
        if (users.some((u) => u.username?.toLowerCase() === username)) {
          return sendJson(res, 409, { message: "Questo username è già in uso." }, origin);
        }
        parentId = `u-${randomUUID()}`;
        users.push({
          id: parentId,
          organizationId: player.organizationId,
          username,
          email: null,
          password: String(body.password ?? ""),
          firstName: String(body.firstName ?? ""),
          lastName: String(body.lastName ?? ""),
          birthDate: null,
          role: "PARENT",
          isActive: true,
          emailVerifiedAt: null,
          mustCompleteOnboarding: true,
        });
      }
      if (!player.parentIds.includes(parentId)) player.parentIds.push(parentId);
      return sendJson(res, 201, { id: parentId }, origin);
    }
  }
  const playerIdMatch = path.match(/^\/players\/([^/]+)$/);
  if (playerIdMatch && method === "GET") {
    const player = players.find((p) => p.id === playerIdMatch[1]);
    if (!player) return sendJson(res, 404, { message: "Giocatore non trovato." }, origin);
    if (user.role === "PLAYER" && player.userId !== user.id) {
      return sendJson(res, 403, { message: "Puoi visualizzare solo il tuo profilo." }, origin);
    }
    if (user.role === "PARENT" && !player.parentIds.includes(user.id)) {
      return sendJson(res, 403, { message: "Puoi visualizzare solo i profili dei tuoi figli." }, origin);
    }
    return sendJson(res, 200, limitPlayer(player, user), origin);
  }
  if (playerIdMatch && method === "PATCH") {
    const player = players.find((p) => p.id === playerIdMatch[1]);
    if (!player) return sendJson(res, 404, { message: "Giocatore non trovato." }, origin);
    const body = await readBody(req);
    if ("teamId" in body) {
      player.teamId = body.teamId;
      player.assignmentStatus = body.teamId ? "ASSIGNED" : "UNASSIGNED";
    }
    if (body.birthDate) player.birthDate = new Date(body.birthDate).toISOString();
    if ("jerseyNumber" in body) player.jerseyNumber = body.jerseyNumber;
    if ("medicalExpiresAt" in body) player.medicalExpiresAt = body.medicalExpiresAt;
    return sendJson(res, 200, serializePlayer(player), origin);
  }
  if (playerIdMatch && method === "DELETE") {
    removeProfile(players, playerIdMatch[1]);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Coaches (returns array to match real backend)
  if (path === "/coaches" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    return sendJson(
      res,
      200,
      coaches.filter((c) => c.organizationId === orgId).map(serializeCoach),
      origin,
    );
  }
  if (path === "/coaches" && method === "POST") {
    if (user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
      return sendJson(res, 403, { message: "Solo il dirigente può creare nuovi allenatori." }, origin);
    }
    const body = await readBody(req);
    const orgId = resolveOrgId(user, req, body.organizationSlug);
    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const firstName = String(body.firstName ?? "").trim();
    if (!username || password.length < 8 || !firstName) {
      return sendJson(
        res,
        400,
        { message: "Nome, username e password temporanea (min 8 caratteri) sono obbligatori." },
        origin,
      );
    }
    if (users.some((u) => u.username && u.username.toLowerCase() === username)) {
      return sendJson(res, 409, { message: "Questo username è già in uso." }, origin);
    }
    const uid = `u-${randomUUID()}`;
    users.push({
      id: uid,
      organizationId: orgId,
      username,
      email: null,
      password,
      firstName,
      lastName: String(body.lastName ?? "").trim(),
      birthDate: "1990-01-01T00:00:00.000Z",
      role: "COACH",
      isActive: true,
      emailVerifiedAt: null,
      mustCompleteOnboarding: true,
    });
    const coach = {
      id: `coach-${randomUUID()}`,
      organizationId: orgId,
      userId: uid,
      licenseNumber: body.licenseNumber ?? null,
      assignmentStatus: "ASSIGNED",
      teamIds: [],
    };
    coaches.push(coach);
    return sendJson(res, 201, serializeCoach(coach), origin);
  }
  const coachIdMatch = path.match(/^\/coaches\/([^/]+)$/);
  if (coachIdMatch && method === "PATCH") {
    const coach = coaches.find((c) => c.id === coachIdMatch[1]);
    if (!coach) return sendJson(res, 404, { message: "Allenatore non trovato." }, origin);
    const body = await readBody(req);
    if ("licenseNumber" in body) coach.licenseNumber = body.licenseNumber;
    return sendJson(res, 200, serializeCoach(coach), origin);
  }
  if (coachIdMatch && method === "DELETE") {
    removeProfile(coaches, coachIdMatch[1]);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Trainings
  if (path === "/trainings" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    let list = trainings.filter((t) => t.organizationId === orgId);
    if (user.role === "PLAYER") {
      const allowed = new Set(players.filter((p) => p.userId === user.id && p.teamId).map((p) => p.teamId));
      list = list.filter((t) => allowed.has(t.teamId));
    } else if (user.role === "PARENT") {
      const allowed = new Set(players.filter((p) => p.parentIds.includes(user.id) && p.teamId).map((p) => p.teamId));
      list = list.filter((t) => allowed.has(t.teamId));
    }
    list = list
      .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
      .map((t) => trainingFor(t, user));
    return sendJson(res, 200, paginate(inRange(list, url), url), origin);
  }
  if (path === "/trainings" && method === "POST") {
    const body = await readBody(req);
    if (new Date(body.endsAt) <= new Date(body.startsAt)) {
      return sendJson(res, 400, { message: "Training end time must be after start time." }, origin);
    }
    const tr = {
      id: `tr-${randomUUID()}`,
      organizationId: resolveOrgId(user, req),
      teamId: body.teamId,
      title: String(body.title ?? "Allenamento"),
      startsAt: new Date(body.startsAt).toISOString(),
      endsAt: new Date(body.endsAt).toISOString(),
      location: String(body.location ?? ""),
      notes: body.notes ?? null,
    };
    trainings.push(tr);
    if (new Date(tr.startsAt) > new Date()) {
      notifications.unshift({
        id: `notification-${randomUUID()}`,
        organizationId: tr.organizationId,
        userId: null,
        trainingId: tr.id,
        type: "TRAINING",
        ...trainingNotice(tr),
        createdAt: new Date().toISOString(),
      });
    }
    return sendJson(res, 201, serializeTraining(tr), origin);
  }
  const ownPlayer = user.role === "PLAYER" ? players.find((p) => p.userId === user.id) : null;
  if (path === "/trainings/pending-attendance" && method === "GET" && user.role === "PLAYER") {
    const pending = trainings
      .filter(
        (t) =>
          ownPlayer?.teamId === t.teamId &&
          new Date(t.startsAt) > new Date() &&
          !attendances.get(t.id)?.has(ownPlayer.id),
      )
      .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
      .map(serializeTraining);
    return sendJson(res, 200, pending, origin);
  }
  const attendanceMatch = path.match(/^\/trainings\/([^/]+)\/attendance$/);
  if (attendanceMatch) {
    const tr = trainings.find((t) => t.id === attendanceMatch[1] && t.organizationId === resolveOrgId(user, req));
    if (!tr) return sendJson(res, 404, { message: "Allenamento non trovato." }, origin);
    const answers = attendances.get(tr.id) ?? new Map();
    if (method === "GET" && !["PLAYER", "PARENT"].includes(user.role)) {
      const team = players.filter((p) => p.teamId === tr.teamId || answers.has(p.id));
      return sendJson(
        res,
        200,
        team.map((p) => {
          const account = findUser(p.userId);
          return {
            id: p.id,
            jerseyNumber: p.jerseyNumber ?? null,
            name: account ? `${account.firstName} ${account.lastName}`.trim() : "",
            status: answers.get(p.id) ?? null,
          };
        }),
        origin,
      );
    }
    if (method !== "PUT" || !ownPlayer) return sendJson(res, 403, { message: "Operazione non consentita." }, origin);
    if (ownPlayer.teamId !== tr.teamId) return sendJson(res, 404, { message: "Allenamento non trovato." }, origin);
    if (new Date(tr.startsAt) <= new Date()) {
      return sendJson(
        res,
        400,
        { message: "L'allenamento è già iniziato: non puoi più cambiare la risposta." },
        origin,
      );
    }
    const { status } = await readBody(req);
    if (!["PRESENT", "ABSENT"].includes(status)) return sendJson(res, 400, { message: "Risposta non valida." }, origin);
    answers.set(ownPlayer.id, status);
    attendances.set(tr.id, answers);
    return sendJson(res, 200, { trainingId: tr.id, playerId: ownPlayer.id, status }, origin);
  }
  const trIdMatch = path.match(/^\/trainings\/([^/]+)$/);
  if (trIdMatch && method === "PATCH") {
    const tr = trainings.find((t) => t.id === trIdMatch[1]);
    if (!tr) return sendJson(res, 404, { message: "Allenamento non trovato." }, origin);
    const body = await readBody(req);
    const nextStart = body.startsAt ? new Date(body.startsAt).toISOString() : tr.startsAt;
    const nextEnd = body.endsAt ? new Date(body.endsAt).toISOString() : tr.endsAt;
    if (new Date(nextEnd) <= new Date(nextStart)) {
      return sendJson(res, 400, { message: "Training end time must be after start time." }, origin);
    }
    if (nextStart !== tr.startsAt || nextEnd !== tr.endsAt || (body.teamId && body.teamId !== tr.teamId)) {
      attendances.delete(tr.id);
    }
    tr.startsAt = nextStart;
    tr.endsAt = nextEnd;
    if (body.teamId) tr.teamId = body.teamId;
    if (body.title !== undefined) tr.title = body.title;
    if (body.location !== undefined) tr.location = body.location;
    if ("notes" in body) tr.notes = body.notes || null;
    const notice = notifications.find((n) => n.trainingId === tr.id);
    if (notice) Object.assign(notice, trainingNotice(tr));
    return sendJson(res, 200, serializeTraining(tr), origin);
  }
  if (trIdMatch && method === "DELETE") {
    const idx = trainings.findIndex((t) => t.id === trIdMatch[1]);
    if (idx >= 0) trainings.splice(idx, 1);
    const noticeIdx = notifications.findIndex((n) => n.trainingId === trIdMatch[1]);
    if (noticeIdx >= 0) notifications.splice(noticeIdx, 1);
    attendances.delete(trIdMatch[1]);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Matches
  if (path === "/matches" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    let list = matches.filter((m) => m.organizationId === orgId);
    if (user.role === "PLAYER") {
      const allowed = new Set(players.filter((p) => p.userId === user.id && p.teamId).map((p) => p.teamId));
      list = list.filter((m) => allowed.has(m.homeTeamId));
    } else if (user.role === "PARENT") {
      const allowed = new Set(players.filter((p) => p.parentIds.includes(user.id) && p.teamId).map((p) => p.teamId));
      list = list.filter((m) => allowed.has(m.homeTeamId));
    }
    list = list
      .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
      .map(serializeMatch);
    return sendJson(res, 200, paginate(inRange(list, url), url), origin);
  }
  if (path === "/matches" && method === "POST") {
    const body = await readBody(req);
    const match = {
      id: `m-${randomUUID()}`,
      organizationId: resolveOrgId(user, req),
      homeTeamId: body.homeTeamId,
      opponentName: String(body.opponentName ?? "Avversario"),
      startsAt: new Date(body.startsAt).toISOString(),
      location: String(body.location ?? ""),
      status: "SCHEDULED",
      homeScore: null,
      awayScore: null,
    };
    matches.push(match);
    return sendJson(res, 201, serializeMatch(match), origin);
  }
  const mIdMatch = path.match(/^\/matches\/([^/]+)$/);
  if (mIdMatch && method === "PATCH") {
    const match = matches.find((m) => m.id === mIdMatch[1]);
    if (!match) return sendJson(res, 404, { message: "Partita non trovata." }, origin);
    const body = await readBody(req);
    if (body.homeTeamId) match.homeTeamId = body.homeTeamId;
    if (body.opponentName !== undefined) match.opponentName = body.opponentName;
    if (body.startsAt) match.startsAt = new Date(body.startsAt).toISOString();
    if (body.location !== undefined) match.location = body.location;
    if (body.status) match.status = body.status;
    if ("homeScore" in body) match.homeScore = body.homeScore;
    if ("awayScore" in body) match.awayScore = body.awayScore;
    return sendJson(res, 200, serializeMatch(match), origin);
  }
  if (mIdMatch && method === "DELETE") {
    const idx = matches.findIndex((m) => m.id === mIdMatch[1]);
    if (idx >= 0) matches.splice(idx, 1);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Payments
  if (path === "/payments" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    let list = payments.filter((p) => p.organizationId === orgId);
    if (user.role === "PLAYER") {
      const ownIds = players.filter((p) => p.userId === user.id).map((p) => p.id);
      list = list.filter((pay) => ownIds.includes(pay.playerId));
    } else if (user.role === "PARENT") {
      const childIds = players.filter((p) => p.parentIds.includes(user.id)).map((p) => p.id);
      list = list.filter((pay) => childIds.includes(pay.playerId));
    }
    const filterPlayerId = url.searchParams.get("playerId");
    if (filterPlayerId) list = list.filter((pay) => pay.playerId === filterPlayerId);
    list = list.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
    return sendJson(res, 200, paginate(list.map(serializePayment), url), origin);
  }
  if (path === "/payments" && method === "POST") {
    const body = await readBody(req);
    const pay = {
      id: `pay-${randomUUID()}`,
      organizationId: resolveOrgId(user, req),
      playerId: body.playerId,
      description: String(body.description ?? "Quota"),
      amountCents: Number(body.amountCents ?? 0),
      dueDate: new Date(body.dueDate).toISOString(),
      paidAt: null,
      status: "DUE",
    };
    payments.push(pay);
    return sendJson(res, 201, serializePayment(pay), origin);
  }
  const payStatusMatch = path.match(/^\/payments\/([^/]+)\/status$/);
  if (payStatusMatch && method === "PATCH") {
    const pay = payments.find((p) => p.id === payStatusMatch[1]);
    if (!pay) return sendJson(res, 404, { message: "Pagamento non trovato." }, origin);
    const body = await readBody(req);
    pay.status = body.status;
    pay.paidAt = body.status === "PAID" ? new Date().toISOString() : null;
    return sendJson(res, 200, serializePayment(pay), origin);
  }
  const payIdMatch = path.match(/^\/payments\/([^/]+)$/);
  if (payIdMatch && method === "DELETE") {
    const idx = payments.findIndex((p) => p.id === payIdMatch[1]);
    if (idx >= 0) payments.splice(idx, 1);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Expenses
  if (path === "/expenses" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    const list = expenses
      .filter((e) => e.organizationId === orgId)
      .sort((a, b) => new Date(b.spentAt) - new Date(a.spentAt));
    return sendJson(res, 200, paginate(list, url), origin);
  }
  if (path === "/expenses" && method === "POST") {
    const body = await readBody(req);
    const exp = {
      id: `exp-${randomUUID()}`,
      organizationId: resolveOrgId(user, req),
      category: String(body.category ?? "Varie"),
      vendor: String(body.vendor ?? ""),
      amountCents: Number(body.amountCents ?? 0),
      spentAt: new Date(body.spentAt).toISOString(),
      notes: body.notes ?? null,
    };
    expenses.push(exp);
    return sendJson(res, 201, exp, origin);
  }
  const expIdMatch = path.match(/^\/expenses\/([^/]+)$/);
  if (expIdMatch && method === "PATCH") {
    const exp = expenses.find((e) => e.id === expIdMatch[1]);
    if (!exp) return sendJson(res, 404, { message: "Spesa non trovata." }, origin);
    const body = await readBody(req);
    if (body.category !== undefined) exp.category = body.category;
    if (body.vendor !== undefined) exp.vendor = body.vendor;
    if (body.amountCents !== undefined) exp.amountCents = Number(body.amountCents);
    if (body.spentAt) exp.spentAt = new Date(body.spentAt).toISOString();
    if ("notes" in body) exp.notes = body.notes || null;
    return sendJson(res, 200, exp, origin);
  }
  if (expIdMatch && method === "DELETE") {
    const idx = expenses.findIndex((e) => e.id === expIdMatch[1]);
    if (idx >= 0) expenses.splice(idx, 1);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Notifications
  if (path === "/notifications" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    const seesAll = user.role === "SUPER_ADMIN" || user.role === "DIRECTOR";
    return sendJson(
      res,
      200,
      notifications.filter((n) => n.organizationId === orgId && (seesAll || receivesNotice(n, user))),
      origin,
    );
  }
  if (path === "/notifications" && method === "POST") {
    const body = await readBody(req);
    const notification = {
      id: `notification-${randomUUID()}`,
      organizationId: resolveOrgId(user, req),
      userId: body.userId ?? null,
      trainingId: null,
      type: body.type ?? "INFO",
      title: String(body.title ?? ""),
      body: String(body.body ?? ""),
      createdAt: new Date().toISOString(),
    };
    notifications.unshift(notification);
    return sendJson(res, 201, notification, origin);
  }
  const notificationMatch = path.match(/^\/notifications\/([^/]+)$/);
  if (notificationMatch && method === "DELETE") {
    const idx = notifications.findIndex((n) => n.id === notificationMatch[1]);
    if (idx >= 0) notifications.splice(idx, 1);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Documents
  if (path === "/documents" && method === "GET") {
    const orgId = resolveOrgId(user, req);
    let list = documents.filter((d) => d.organizationId === orgId);
    if (user.role === "COACH") {
      list = list.filter((d) => ["COACHES", "COACHES_PLAYERS", "ALL"].includes(d.audience));
    } else if (user.role === "PLAYER" || user.role === "PARENT") {
      list = list.filter(
        (d) =>
          ["PLAYERS", "COACHES_PLAYERS", "ALL"].includes(d.audience) ||
          d.uploadedById === user.id,
      );
    }
    return sendJson(res, 200, list.map(serializeDocument), origin);
  }
  if (path === "/documents" && method === "POST") {
    const body = await readBody(req);
    const doc = {
      id: `doc-${randomUUID()}`,
      organizationId: resolveOrgId(user, req),
      name: String(body.name ?? "Documento"),
      mimeType: String(body.mimeType ?? "application/octet-stream"),
      storageKey: String(body.storageKey ?? ""),
      audience: user.role === "PLAYER" ? "DIRECTORS" : body.audience ?? "COACHES_PLAYERS",
      uploadedById: user.id,
      createdAt: new Date().toISOString(),
    };
    documents.unshift(doc);
    return sendJson(res, 201, serializeDocument(doc), origin);
  }
  const docContentMatch = path.match(/^\/documents\/([^/]+)\/content$/);
  if (docContentMatch && method === "GET") {
    const doc = documents.find((d) => d.id === docContentMatch[1] && d.organizationId === resolveOrgId(user, req));
    if (!doc) return sendJson(res, 404, { message: "Documento non trovato." }, origin);
    return sendJson(res, 200, { name: doc.name, mimeType: doc.mimeType, storageKey: doc.storageKey }, origin);
  }
  const docIdMatch = path.match(/^\/documents\/([^/]+)$/);
  if (docIdMatch && method === "DELETE") {
    const idx = documents.findIndex((d) => d.id === docIdMatch[1]);
    if (idx === -1) return sendJson(res, 404, { message: "Documento non trovato." }, origin);
    const doc = documents[idx];
    const isManager = user.role === "SUPER_ADMIN" || user.role === "DIRECTOR";
    if (!isManager && doc.uploadedById !== user.id) {
      return sendJson(res, 403, { message: "Puoi eliminare solo i documenti caricati da te." }, origin);
    }
    documents.splice(idx, 1);
    return sendJson(res, 200, { deleted: true }, origin);
  }

  // Unassigned
  if (path === "/unassigned" && method === "GET") {
    return sendJson(
      res,
      200,
      {
        players: players
          .filter((p) => p.assignmentStatus === "UNASSIGNED")
          .map((p) => serializePlayer(p)),
        coaches: coaches
          .filter((c) => c.assignmentStatus === "UNASSIGNED")
          .map(serializeCoach),
        directors: [],
      },
      origin,
    );
  }
  const assignTeamMatch = path.match(/^\/unassigned\/([^/]+)\/assign-team$/);
  if (assignTeamMatch && method === "POST") {
    const body = await readBody(req);
    const p = players.find((item) => item.id === assignTeamMatch[1]);
    if (p) {
      p.teamId = body.teamId ?? null;
      p.assignmentStatus = p.teamId ? "ASSIGNED" : "UNASSIGNED";
      return sendJson(res, 200, serializePlayer(p), origin);
    }
    const c = coaches.find((item) => item.id === assignTeamMatch[1]);
    if (c) {
      if (body.teamId && !c.teamIds.includes(body.teamId)) c.teamIds.push(body.teamId);
      c.assignmentStatus = "ASSIGNED";
      return sendJson(res, 200, serializeCoach(c), origin);
    }
    return sendJson(res, 404, { message: "Profilo non trovato." }, origin);
  }

  return sendJson(res, 404, { message: `Route not found: ${method} ${path}` }, origin);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[demo-api] Listening on http://127.0.0.1:${PORT}${PREFIX} (in-memory)`);
});

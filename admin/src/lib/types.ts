export type Page<T> = { items: T[]; total: number; page: number; limit: number; pages: number };

export type Admin = { id: number; name: string; username: string; role: "owner" | "staff"; active: boolean };

export type Level = "sum" | "aimag" | "uls";
export type Title = { id: number | null; name: string; level: Level | null };
export type TitleRow = { id: number; name: string; level: Level; order: number };

export type Card = { id: number; name: string; title: Title; aimag: string; photo: string | null };
export type Wrestler = Card & {
  cutout: string | null;
  sum: string;
  club: string;
  sportsCommittee: string;
  birthDate: string | null;
  height: number | null;
  weight: number | null;
  linked: boolean;
  user?: { name: string; phone: string | null } | null;
};
export type TitleHistory = { id: number; year: number; naadam: string; title: Title };

export type Match = {
  id: number;
  round: number;
  position: number;
  status: "pending" | "live" | "done";
  bye: boolean;
  red: Card;
  blue: Card | null;
  winnerId: number | null;
  redReadyAt: string | null;
  blueReadyAt: string | null;
  undoNo: number;
};

export type Status = "draft" | "registration" | "closed" | "live" | "finished" | "cancelled";
export type Tournament = {
  id: number;
  name: string;
  date: string;
  location: string;
  size: number;
  rounds: number;
  status: Status;
  currentRound: number;
  roundConfirmed: boolean;
  registration: "open" | "opens_later" | "closed";
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  champion: Card | null;
  registered: number;
};
export type Progress = Omit<Tournament, "rounds"> & {
  pointRuleId: number;
  pendingEntries: number;
  wrestlers: number;
  remaining: number;
  totalRounds: number;
  rounds: { round: number; total: number; done: number; matches: Match[] }[];
  drawn: boolean;
  drawKey: string | null;
  roundStarted: boolean;
  lastResult: Match | null;
  canUndo: boolean;
  finalDone: boolean;
};

export type MatchCheck = { match: Match; tournament: Tournament; resultBy: string | null };

export type Entry = { id: number; status: string; reason: string; createdAt: string; wrestler: Card };

export type RequestType = "entries" | "roles" | "titles" | "profiles";
export type Counts = Record<RequestType | "total", number>;
export type RequestRow = {
  id: number;
  status: string;
  reason: string;
  createdAt: string;
  wrestler: Card | null;
  tournament?: { id: number; name: string; date: string; size: number };
  name?: string;
  aimag?: string;
  titleLevel?: Level | null;
  user?: { name: string; phone: string | null };
  title?: Title;
  year?: number;
  naadam?: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  // Phone only: the wrestler proved the new number with an SMS code
  verified?: boolean;
};

export type PointRule = {
  id: number;
  name: string;
  participationBonus: number;
  firstPaidRound: number;
  byeCounts: boolean;
  pointsByRoundsWon: Record<string, number>;
  totalByRoundsWon: Record<string, number>;
};

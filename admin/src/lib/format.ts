import { API_URL } from "./api";
import type { Bout, Level, Match, Meeting, MeetingStatus, Season, Stage, Status } from "./types";

// "2027-03-13" → "2027 оны 3-р сарын 13". Calendar dates are never converted through a timezone.
export function longDate(value: string | null | undefined) {
  const [y, m, d] = (value || "").split("-").map(Number);
  return y && m && d ? `${y} оны ${m}-р сарын ${d}` : "Өдөр сонгоогүй";
}

export const photoSrc = (url: string | null | undefined) => (url?.startsWith("/uploads/") ? `${API_URL}${url}` : null);

export const STATUS: Record<Status, { label: string; tone: "gray" | "red" | "gold" | "blue" }> = {
  draft: { label: "Ноорог", tone: "gray" },
  registration: { label: "Бүртгэл", tone: "gold" },
  closed: { label: "Бүртгэл хаагдсан", tone: "gray" },
  live: { label: "Явагдаж байна", tone: "red" },
  finished: { label: "Дууссан", tone: "blue" },
  cancelled: { label: "Цуцалсан", tone: "gray" },
};

// Published, but the registration day has not come yet
export const statusOf = (t: { status: Status; registration: string }) =>
  t.status !== "registration" || t.registration === "open"
    ? STATUS[t.status]
    : t.registration === "opens_later"
      ? { label: "Удахгүй нээгдэнэ", tone: "gold" as const }
      : { label: "Бүртгэлийн хугацаа дууссан", tone: "gray" as const };

export const LEVEL: Record<Level, string> = { uls: "Улсын цолтой", aimag: "Аймгийн цолтой", sum: "Сумын цолтой" };
export const FIELD: Record<string, string> = { weight: "Жин", height: "Өндөр", aimag: "Аймаг", sum: "Сум", club: "Дэвжээ", phone: "Утас" };
export const UNIT: Record<string, string> = { weight: " кг", height: " см" };

// ---- Алтан цом ----
type Look = { label: string; tone: "gray" | "red" | "gold" | "blue" };
export const SEASON_STATUS: Record<Season["status"], Look> = {
  draft: { label: "Ноорог", tone: "gray" },
  live: { label: "Явагдаж байна", tone: "red" },
  finished: { label: "Дууссан", tone: "blue" },
};
export const MEETING_STATUS: Record<MeetingStatus, Look> = {
  scheduled: { label: "Товлосон", tone: "gold" },
  live: { label: "Одоо", tone: "red" },
  done: { label: "Дууссан", tone: "blue" },
  cancelled: { label: "Цуцалсан", tone: "gray" },
};
export const STAGE: Record<Stage, string> = { league: "Тойрог", semifinal: "Хагас шигшээ", third: "3-р байр", final: "Финал" };
export const stageOf = (m: { stage: Stage; round: number | null }) => (m.stage === "league" ? `${m.round}-р тойрог` : STAGE[m.stage]);
export const versus = (m: Pick<Meeting, "home" | "away">) => `${m.home.shortName} – ${m.away.shortName}`;

// A bout in the shape of a match: home is red, away is blue
export const boutMatch = (b: Bout): Match => ({
  id: b.id,
  round: b.round,
  position: b.position,
  status: b.status,
  bye: false,
  red: b.home,
  blue: b.away,
  winnerId: b.winnerId,
  redReadyAt: null,
  blueReadyAt: null,
  undoNo: b.undoNo,
});

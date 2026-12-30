import { photoSrc } from "@/lib/format";
import type { Team } from "@/lib/types";

// The team's mark: its logo, or two letters on its colour
export function Tile({ team, size = 52 }: { team: Pick<Team, "letters" | "color" | "logo">; size?: number }) {
  const src = photoSrc(team.logo);
  return (
    <span className="tile" aria-hidden style={{ width: size, height: size, fontSize: size * 0.38, borderRadius: size * 0.25, background: src ? "#fff" : team.color }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" /> : team.letters}
    </span>
  );
}

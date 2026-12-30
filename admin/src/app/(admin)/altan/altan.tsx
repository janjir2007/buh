"use client";

import { useState } from "react";
import { SelectField, Tabs } from "@/components/fields";
import { PageView } from "@/components/page";
import { DataView, Empty } from "@/components/states";
import { UnsentPanel } from "@/components/unsent-panel";
import { useAdmin } from "@/lib/auth";
import { useFetch, invalidate, useQueryState } from "@/lib/hooks";
import type { Season } from "@/lib/types";
import { useUnsent } from "@/lib/unsent";
import { MeetingResults } from "./meeting-results";
import { Meetings } from "./meetings";
import { SeasonTab } from "./season";
import { Teams } from "./teams";

type Tab = "results" | "meetings" | "teams" | "season";

export function Altan() {
  const me = useAdmin();
  const owner = me.role === "owner";
  const q = useQueryState();
  const load = useFetch<Season[]>("/altan/seasons");
  // Results being sent right now are not "unsent" yet
  const [sending, setSending] = useState<number | null>(null);
  const unsent = useUnsent("bout").filter((u) => u.matchId !== sending);

  const tabs: [Tab, string][] = [
    ["results", "Дүн оруулах"],
    ["meetings", "Уулзалтууд"],
    ["teams", "Багууд"],
    ...(owner ? ([["season", "Улирал"]] as [Tab, string][]) : []),
  ];
  const asked = tabs.find(([t]) => t === q.get("tab"))?.[0];

  return (
    <PageView title="Алтан цом">
      <DataView load={load}>
        {(seasons) => {
          const season = seasons.find((s) => String(s.id) === q.get("s")) ?? seasons.find((s) => s.status === "live") ?? seasons[0];
          const tab = asked ?? (season?.status === "live" ? "results" : owner ? "season" : "teams");
          return (
            <>
              <Tabs label="Алтан цомын хэсэг" value={tab} items={tabs} onChange={(v) => q.set({ tab: v, m: null, team: null })} />
              {seasons.length > 1 && season && (
                <SelectField label="Улирал" value={String(season.id)} onChange={(v) => q.set({ s: v, m: null, team: null })} options={seasons.map((s) => [String(s.id), s.name])} />
              )}
              <div style={{ marginTop: 20 }}>
                {unsent.map((u) => (
                  <UnsentPanel key={u.matchId} item={u} onDone={async () => invalidate()} />
                ))}
                {tab === "season" ? (
                  <SeasonTab key={season?.id} season={season} />
                ) : !season ? (
                  <Empty title="Улирал хараахан алга">
                    <div>Эзэмшигч &quot;Улирал&quot; хэсэгт шинэ улирал үүсгэнэ.</div>
                  </Empty>
                ) : tab === "results" ? (
                  <MeetingResults key={season.id} season={season} onSending={setSending} blocked={unsent.filter((u) => !u.outcome).map((u) => u.matchId)} />
                ) : tab === "meetings" ? (
                  <Meetings key={season.id} season={season} />
                ) : (
                  <Teams key={season.id} season={season} />
                )}
              </div>
            </>
          );
        }}
      </DataView>
    </PageView>
  );
}

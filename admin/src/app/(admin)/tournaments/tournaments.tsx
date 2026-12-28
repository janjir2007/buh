"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { SearchBox, Tabs } from "@/components/fields";
import { PageView } from "@/components/page";
import { DataView, Empty, Pager, Pill } from "@/components/states";
import { toQuery } from "@/lib/api";
import { longDate, STATUS, statusOf } from "@/lib/format";
import { useFetch, useQueryState } from "@/lib/hooks";
import type { Page, Status, Tournament } from "@/lib/types";

const TABS: [string, string][] = [["", "Бүгд"], ...(["draft", "registration", "closed", "live", "finished", "cancelled"] as Status[]).map((s): [string, string] => [s, STATUS[s].label])];

export function Tournaments() {
  const q = useQueryState();
  const status = q.get("status");
  const search = q.get("q");
  const load = useFetch<Page<Tournament>>(`/tournaments${toQuery({ status, q: search, page: q.page, limit: 20 })}`);
  return (
    <PageView
      title="Тэмцээнүүд"
      subtitle="Бүртгэл, оноолт, явц"
      actions={
        <Link className="btn" href="/tournaments/new">
          <Plus size={20} aria-hidden /> Шинэ тэмцээн
        </Link>
      }
    >
      <Tabs label="Төлөв" value={status} items={TABS} onChange={(v) => q.set({ status: v })} />
      <SearchBox label="Тэмцээний нэрээр хайх" value={search} onChange={(v) => q.set({ q: v })} />
      <DataView load={load}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="list">
                {data.items.map((t) => (
                  <li key={t.id}>
                    <Link className="info" href={`/tournaments/${t.id}`}>
                      <strong>{t.name}</strong>
                      <span>
                        {longDate(t.date)}, {t.location}
                      </span>
                    </Link>
                    <span className="muted">{t.champion ? `Түрүүлсэн: ${t.champion.name}` : `${t.registered} / ${t.size} бөх`}</span>
                    <Pill tone={statusOf(t).tone}>{statusOf(t).label}</Pill>
                  </li>
                ))}
              </ul>
              <Pager data={data} onPage={(page) => q.set({ page })} />
            </>
          ) : (
            <Empty title="Тэмцээн олдсонгүй" />
          )
        }
      </DataView>
    </PageView>
  );
}

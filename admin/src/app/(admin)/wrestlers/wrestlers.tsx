"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { SearchBox, Tabs } from "@/components/fields";
import { PageView } from "@/components/page";
import { DataView, Empty, Pager, Pill } from "@/components/states";
import { toQuery } from "@/lib/api";
import { useFetch, useQueryState } from "@/lib/hooks";
import type { Page, Wrestler } from "@/lib/types";

export function Wrestlers() {
  const q = useQueryState();
  const level = q.get("level");
  const search = q.get("q");
  const load = useFetch<Page<Wrestler>>(`/wrestlers${toQuery({ q: search, level, page: q.page, limit: 30 })}`);
  return (
    <PageView
      title="Бөхчүүд"
      subtitle={load.data && `${load.data.total} бөх`}
      actions={
        <Link className="btn" href="/wrestlers/new">
          <Plus size={20} aria-hidden /> Бөх нэмэх
        </Link>
      }
    >
      <SearchBox label="Нэр эсвэл аймгаар хайх" value={search} onChange={(v) => q.set({ q: v })} />
      <Tabs
        label="Цолны түвшин"
        value={level}
        items={[
          ["", "Бүгд"],
          ["uls", "Улс"],
          ["aimag", "Аймаг"],
          ["sum", "Сум"],
        ]}
        onChange={(v) => q.set({ level: v })}
      />
      <DataView load={load}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="list">
                {data.items.map((w) => (
                  <li key={w.id}>
                    <Avatar photo={w.photo} />
                    <Link className="info" href={`/wrestlers/${w.id}`}>
                      <strong>{w.name}</strong>
                      <span>
                        {w.title.name}, {w.aimag}
                      </span>
                    </Link>
                    {w.linked && <Pill>Апп-тай</Pill>}
                  </li>
                ))}
              </ul>
              <Pager data={data} onPage={(page) => q.set({ page })} />
            </>
          ) : (
            <Empty title="Бөх олдсонгүй" />
          )
        }
      </DataView>
    </PageView>
  );
}

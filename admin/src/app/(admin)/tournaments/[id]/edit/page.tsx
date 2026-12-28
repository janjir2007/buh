import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditTournament } from "../../form";

export const metadata: Metadata = { title: "Тэмцээн засах" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,10}$/.test(id)) notFound();
  return <EditTournament key={id} id={Number(id)} />;
}

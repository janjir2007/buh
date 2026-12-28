import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TournamentPage } from "./tournament";

export const metadata: Metadata = { title: "Тэмцээн" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,10}$/.test(id)) notFound();
  return <TournamentPage key={id} id={Number(id)} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WrestlerPage } from "./wrestler";

export const metadata: Metadata = { title: "Бөх" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,10}$/.test(id)) notFound();
  return <WrestlerPage key={id} id={Number(id)} />;
}

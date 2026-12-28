import type { Metadata } from "next";
import { NewTournament } from "../form";

export const metadata: Metadata = { title: "Шинэ тэмцээн" };

export default function Page() {
  return <NewTournament />;
}

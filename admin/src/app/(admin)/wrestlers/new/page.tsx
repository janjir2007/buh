import type { Metadata } from "next";
import { NewWrestler } from "../form";

export const metadata: Metadata = { title: "Бөх нэмэх" };

export default function Page() {
  return <NewWrestler />;
}

import type { Metadata } from "next";
import { Tournaments } from "./tournaments";

export const metadata: Metadata = { title: "Тэмцээнүүд" };

export default function Page() {
  return <Tournaments />;
}

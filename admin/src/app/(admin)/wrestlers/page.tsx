import type { Metadata } from "next";
import { Wrestlers } from "./wrestlers";

export const metadata: Metadata = { title: "Бөхчүүд" };

export default function Page() {
  return <Wrestlers />;
}

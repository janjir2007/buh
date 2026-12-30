import type { Metadata } from "next";
import { Altan } from "./altan";

export const metadata: Metadata = { title: "Алтан цом" };

export default function Page() {
  return <Altan />;
}

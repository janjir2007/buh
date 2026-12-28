import type { Metadata } from "next";
import { Results } from "./results";

export const metadata: Metadata = { title: "Дүн оруулах" };

export default function Page() {
  return <Results />;
}

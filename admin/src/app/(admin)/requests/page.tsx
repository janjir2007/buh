import type { Metadata } from "next";
import { Requests } from "./requests";

export const metadata: Metadata = { title: "Хүсэлтүүд" };

export default function Page() {
  return <Requests />;
}

import type { Metadata } from "next";
import { SalesScreen } from "./sales-screen";

export const metadata: Metadata = { title: "Sales" };

export default function Page() {
  return <SalesScreen />;
}

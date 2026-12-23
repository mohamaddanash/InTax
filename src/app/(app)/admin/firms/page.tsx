import type { Metadata } from "next";
import { FirmsScreen } from "./firms-screen";

export const metadata: Metadata = { title: "Firms" };

export default function Page() {
  return <FirmsScreen />;
}

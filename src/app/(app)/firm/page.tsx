import type { Metadata } from "next";
import { FirmScreen } from "./firm-screen";

export const metadata: Metadata = { title: "Your firm" };

export default function FirmPage() {
  return <FirmScreen />;
}

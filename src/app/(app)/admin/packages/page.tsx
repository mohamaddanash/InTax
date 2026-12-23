import type { Metadata } from "next";
import { PackagesScreen } from "./packages-screen";

export const metadata: Metadata = { title: "Packages" };

export default function Page() {
  return <PackagesScreen />;
}

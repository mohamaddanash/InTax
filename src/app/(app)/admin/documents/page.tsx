import type { Metadata } from "next";
import { DocumentsScreen } from "./documents-screen";

export const metadata: Metadata = { title: "Tax documents" };

export default function Page() {
  return <DocumentsScreen />;
}

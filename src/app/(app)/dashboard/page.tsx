import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatScreen } from "./chat-screen";

export const metadata: Metadata = { title: "Ask" };

export default function DashboardPage() {
  return (
    <Suspense>
      <ChatScreen />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteScreen } from "./invite-screen";

export const metadata: Metadata = { title: "Join a firm" };

/** Where firm invitation links (`acceptUrl` from POST /api/firm/invitations) land. */
export default function InvitePage() {
  return (
    <Suspense>
      <InviteScreen />
    </Suspense>
  );
}

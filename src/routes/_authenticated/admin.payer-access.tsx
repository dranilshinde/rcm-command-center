import { createFileRoute } from "@tanstack/react-router";
import { PlatformPayerAccess } from "@/components/rcm/platform-payer-access";

export const Route = createFileRoute("/_authenticated/admin/payer-access")({
  head: () => ({
    meta: [
      { title: "Payer Accounts — RCM Buddy" },
      { name: "description", content: "Invite insurer and TPA users, set their hospital access and suspend or revoke accounts." },
      { property: "og:title", content: "Payer Accounts — RCM Buddy" },
      { property: "og:description", content: "Invite insurer and TPA users, set their hospital access and suspend or revoke accounts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlatformPayerAccess,
});

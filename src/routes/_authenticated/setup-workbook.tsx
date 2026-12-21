import { createFileRoute } from "@tanstack/react-router";
import { SetupWorkbook } from "@/components/rcm/setup-workbook";
export const Route = createFileRoute("/_authenticated/setup-workbook")({
  head: () => ({ meta: [
    { title: "Hospital Setup Workbook — RCM Buddy" },
    { name: "description", content: "Download a guided setup workbook and review hospital settings before saving." },
    { property: "og:title", content: "Hospital Setup Workbook — RCM Buddy" },
    { property: "og:description", content: "One guided Excel workbook for hospital, payers, contacts, contest limits, time targets and team." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SetupWorkbook,
});

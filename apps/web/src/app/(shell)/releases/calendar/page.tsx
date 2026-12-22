import { Suspense } from "react";
import { CalendarView } from "@/components/pages/releases";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("releases.calendarTitle", "meta.calendar");

export default function CalendarPage() {
  return (
    <Suspense>
      <CalendarView />
    </Suspense>
  );
}

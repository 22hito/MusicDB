import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarView } from "@/components/pages/releases";

export const metadata: Metadata = {
  title: "Календар релізів",
  description: "Що вийшло й що вийде — по днях місяця.",
};

export default function CalendarPage() {
  return (
    <Suspense>
      <CalendarView />
    </Suspense>
  );
}

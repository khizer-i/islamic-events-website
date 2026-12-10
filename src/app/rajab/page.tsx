import HijriMonthPage, { hijriMonthMetadata } from "@/components/HijriMonthPage";
import { RAJAB } from "@/lib/hijri-months";

// Hourly, like the other lists: each regeneration reads the events table.
export const revalidate = 3600;

export const generateMetadata = () => hijriMonthMetadata(RAJAB);

export default function RajabPage() {
  return <HijriMonthPage config={RAJAB} />;
}

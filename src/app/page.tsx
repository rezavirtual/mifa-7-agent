import MifaAssistant from "@/components/MifaAssistant";
import { getManualMeta } from "@/lib/manual-search";
import { getAllVideoGuides } from "@/lib/sg-official-search";
import { getLatestUpdates, getTopFaqs } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [faqPayload, manualMeta, latestUpdates, videoGuides] =
    await Promise.all([
      getTopFaqs(),
      Promise.resolve(getManualMeta()),
      getLatestUpdates(),
      Promise.resolve(getAllVideoGuides()),
    ]);

  return (
    <MifaAssistant
      initialFaqPayload={faqPayload}
      initialUpdates={latestUpdates}
      videoGuides={videoGuides}
      manualPages={manualMeta.totalPdfPages}
    />
  );
}

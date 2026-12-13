import MifaAssistant from "@/components/MifaAssistant";
import { getManualMeta } from "@/lib/manual-search";
import { getTopFaqs } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [faqPayload, manualMeta] = await Promise.all([
    getTopFaqs(),
    Promise.resolve(getManualMeta()),
  ]);

  return (
    <MifaAssistant
      initialFaqPayload={faqPayload}
      manualPages={manualMeta.totalPdfPages}
    />
  );
}

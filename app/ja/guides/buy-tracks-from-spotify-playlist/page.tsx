import BuyingGuide from "@/app/components/BuyingGuide";
import { buyingGuideMetadata } from "@/lib/seo/buyingGuide";

export const metadata = buyingGuideMetadata("ja");

export default function JapaneseBuyingGuide() {
  return <BuyingGuide language="ja" />;
}

import BuyingGuide from "@/app/components/BuyingGuide";
import { buyingGuideMetadata } from "@/lib/seo/buyingGuide";

export const metadata = buyingGuideMetadata("en");

export default function BuyTracksFromSpotifyGuide() {
  return <BuyingGuide language="en" />;
}

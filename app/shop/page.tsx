import type { Metadata } from "next";
import { ShopExperience } from "@/components/marketplace/shop-experience";

export const metadata: Metadata = {
  title: "Find your next vehicle",
  description: "Build a private shopper profile and discover vehicles from participating dealerships.",
};

export default function ShopPage() {
  return <ShopExperience />;
}

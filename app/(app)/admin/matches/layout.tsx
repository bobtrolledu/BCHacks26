import { LiveFeed } from "@/components/matches/live-feed";

/** Keeps the feed live across filter changes; the page itself re-renders with each filter. */
export default function MatchesLayout({ children }: LayoutProps<"/admin/matches">) {
  return (
    <>
      <LiveFeed />
      {children}
    </>
  );
}

import { GameOpsPanel } from "@/components/admin/game-ops-panel";
import { GreedyClassicAdminPanel } from "@/components/admin/greedy-classic-admin-panel";

export default function ManageGreedyClassicPage() {
  return (
    <div className="space-y-10">
      <GreedyClassicAdminPanel />
      <GameOpsPanel slug="greedy-classic" gameName="Monkey Wheel" />
    </div>
  );
}

import { GameOpsPanel } from "@/components/admin/game-ops-panel";
import { GreedyAdminPanel } from "@/components/admin/greedy-admin-panel";

export default function ManageGreedyPage() {
  return (
    <div className="space-y-10">
      <GreedyAdminPanel />
      <GameOpsPanel slug="greedy" gameName="Greedy" />
    </div>
  );
}

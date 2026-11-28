import { GameOpsPanel } from "@/components/admin/game-ops-panel";
import { Lucky77AdminPanel } from "@/components/admin/lucky-77-admin-panel";

export default function ManageLucky77Page() {
  return (
    <div className="space-y-10">
      <Lucky77AdminPanel />
      <GameOpsPanel slug="lucky-77" gameName="Lucky 77" />
    </div>
  );
}

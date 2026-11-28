import { GameOpsPanel } from "@/components/admin/game-ops-panel";
import { TeenPattiAdminPanel } from "@/components/admin/teen-patti-admin-panel";

export default function ManageTeenPattiPage() {
  return (
    <div className="space-y-10">
      <TeenPattiAdminPanel />
      <GameOpsPanel slug="teen-patti" gameName="তিন পাত্তি" />
    </div>
  );
}

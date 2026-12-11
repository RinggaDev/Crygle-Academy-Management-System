import { getSettingsWorkspace } from "@/features/settings/queries";
import { SettingsWorkspace } from "@/features/settings/components/settings-workspace";

export default async function SettingsPage() {
  const workspace = await getSettingsWorkspace();
  return <SettingsWorkspace workspace={workspace} />;
}

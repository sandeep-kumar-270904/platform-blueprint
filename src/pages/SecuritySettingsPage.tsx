import { SettingsLayout } from "./SettingsLayout";
import { SecuritySettings } from "@/components/dashboard/SecuritySettings";

export default function SecuritySettingsPage() {
  return (
    <SettingsLayout>
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-medium">Security Center</h3>
          <p className="text-sm text-muted-foreground">
            Manage your password, connected sign-in providers, active sessions, and login alerts.
          </p>
        </div>
        <SecuritySettings />
      </div>
    </SettingsLayout>
  );
}

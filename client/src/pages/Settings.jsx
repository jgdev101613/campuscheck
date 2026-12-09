import { isAdmin, useMe } from '../lib/api.js';
import { Page } from '../components/ui.jsx';
import { InstallSection, LogsSection, NotificationsSection, PreferencesSection, PrivacySection, SecuritySection } from '../components/SettingsSections.jsx';
import { AcademicSection, DataSection, TapPasswordSection, TestingSection } from '../components/AdminSections.jsx';

export default function Settings() {
  const { data: me } = useMe(), admin = isAdmin(me);
  return (
    <Page title="Settings">
      <div className="space-y-3">
        {admin && <AcademicSection />}
        {admin && <DataSection />}
        {me.role === 'superadmin' && <TapPasswordSection />}
        {me.role === 'superadmin' && <TestingSection />}
        <PreferencesSection admin={me.role === 'superadmin'} />
        {me.role !== 'superadmin' && <NotificationsSection />}
        {me.role !== 'superadmin' && <PrivacySection />}
        <SecuritySection />
        <InstallSection />
        <LogsSection />
      </div>
    </Page>
  );
}

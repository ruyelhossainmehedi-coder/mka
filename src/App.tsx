import { useCallback, useEffect, useState } from 'react';
import {
  AdmissionApplication,
  AdmissionCustomField,
  AdmissionStatus,
  AttendanceRecord,
  NoticeItem,
  PortalSection,
  SchoolPhoto,
  SiteSettings,
  StudentResult,
  TeacherAccount,
  TeacherProfile,
  ToastMessage,
} from './types/portal';
import {
  STORAGE_KEYS,
  deleteAttendanceSafe,
  deleteResultSafe,
  loadActiveTeacherSession,
  loadAdmissionFields,
  loadAdmissions,
  loadAttendance,
  loadGallery,
  loadNotices,
  loadResults,
  loadSiteSettings,
  loadTeachers,
  saveActiveTeacherSession,
  saveAdmissionFields,
  saveAdmissions,
  saveGallery,
  saveNotices,
  saveSiteSettings,
  saveTeachers,
  upsertAttendanceSafe,
  upsertResultSafe,
} from './data/portalStorage';
import { PortalHeader } from './components/PortalHeader';
import { NoticeSection } from './components/NoticeSection';
import { AdmissionSection } from './components/AdmissionSection';
import { AdminSection } from './components/AdminSection';
import { PortalFooter } from './components/PortalFooter';
import { ToastBanner } from './components/ToastBanner';

export default function App() {
  const [activeSection, setActiveSection] = useState<PortalSection>(PortalSection.NEWS);
  const [settings, setSettings] = useState<SiteSettings>(() => loadSiteSettings());
  const [notices, setNotices] = useState<NoticeItem[]>(() => loadNotices());
  const [results, setResults] = useState<StudentResult[]>(() => loadResults());
  const [admissions, setAdmissions] = useState<AdmissionApplication[]>(() => loadAdmissions());
  const [admissionFields, setAdmissionFields] = useState<AdmissionCustomField[]>(() =>
    loadAdmissionFields(),
  );
  const [teachers, setTeachers] = useState<TeacherProfile[]>(() => loadTeachers());
  const [activeAccount, setActiveAccount] = useState<TeacherAccount | null>(() =>
    loadActiveTeacherSession(),
  );
  const [gallery, setGallery] = useState<SchoolPhoto[]>(() => loadGallery());
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => loadAttendance());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  // Multi-teacher real-time cross-tab synchronization via storage events
  useEffect(() => {
    const onStorageSync = (event: StorageEvent) => {
      switch (event.key) {
        case STORAGE_KEYS.siteSettings:
          setSettings(loadSiteSettings());
          break;
        case STORAGE_KEYS.news:
          setNotices(loadNotices());
          break;
        case STORAGE_KEYS.results:
          setResults(loadResults());
          break;
        case STORAGE_KEYS.admissions:
          setAdmissions(loadAdmissions());
          break;
        case STORAGE_KEYS.admissionFields:
          setAdmissionFields(loadAdmissionFields());
          break;
        case STORAGE_KEYS.teachers:
          setTeachers(loadTeachers());
          break;
        case STORAGE_KEYS.gallery:
          setGallery(loadGallery());
          break;
        case STORAGE_KEYS.attendance:
          setAttendance(loadAttendance());
          break;
        default:
          break;
      }
    };
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  // Sync browser title, SEO meta tags, canonical URL, and School JSON-LD with editable settings
  useEffect(() => {
    const title = `${settings.academyName} | MKA Official Portal`;
    const description =
      settings.heroSubtitle.trim() ||
      `${settings.academyName} এর অফিসিয়াল পোর্টাল — নোটিশ, ক্লাস রুটিন, ফলাফল ও অনলাইন ভর্তি।`;

    document.title = title;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[property="og:site_name"]', settings.academyName);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);

    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    let ogUrlMeta = document.querySelector('meta[property="og:url"]');
    if (!ogUrlMeta) {
      ogUrlMeta = document.createElement('meta');
      ogUrlMeta.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlMeta);
    }
    ogUrlMeta.setAttribute('content', canonicalUrl);

    const jsonLdEl = document.getElementById('mka-schema-jsonld');
    if (jsonLdEl) {
      jsonLdEl.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'School',
        name: settings.academyName,
        alternateName: ['Mishira Khatun Academy', 'MKA', 'MKA Official Portal'],
        url: canonicalUrl,
        description,
        telephone: settings.contactPhone,
        address: {
          '@type': 'PostalAddress',
          streetAddress: settings.contactAddress,
          addressCountry: 'BD',
        },
        inLanguage: 'bn',
      });
    }
  }, [settings.academyName, settings.heroSubtitle, settings.contactAddress, settings.contactPhone]);

  const handleLogin = (account: TeacherAccount) => {
    setActiveAccount(account);
    saveActiveTeacherSession(account);
  };

  const handleLogout = () => {
    setActiveAccount(null);
    saveActiveTeacherSession(null);
  };

  const handleSaveSettings = (nextSettings: SiteSettings) => {
    setSettings(nextSettings);
    if (!saveSiteSettings(nextSettings)) {
      notify('ব্রাউজার স্টোরেজ পূর্ণ। ছোট আকারের লোগো ব্যবহার করুন।', 'error');
    }
  };

  const handleAddOrUpdateNotice = (notice: NoticeItem, isEditing: boolean) => {
    const latest = loadNotices();
    const updated = isEditing
      ? latest.map((item) => (item.id === notice.id ? notice : item))
      : [notice, ...latest];
    const sorted = [...updated].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    setNotices(sorted);
    saveNotices(sorted);
  };

  const handleDeleteNotice = (id: number) => {
    const next = loadNotices().filter((item) => item.id !== id);
    setNotices(next);
    saveNotices(next);
  };

  const handleAddOrUpdateResult = (result: StudentResult) => {
    const next = upsertResultSafe(result);
    setResults(next);
  };

  const handleDeleteResult = (id: string) => {
    const next = deleteResultSafe(id);
    setResults(next);
  };

  const handleSubmitApplication = (application: AdmissionApplication) => {
    const next = [application, ...loadAdmissions()];
    setAdmissions(next);
    saveAdmissions(next);
  };

  const handleUpdateAdmissionStatus = (id: string, status: AdmissionStatus) => {
    const next = loadAdmissions().map((item) => (item.id === id ? { ...item, status } : item));
    setAdmissions(next);
    saveAdmissions(next);
  };

  const handleDeleteAdmission = (id: string) => {
    const next = loadAdmissions().filter((item) => item.id !== id);
    setAdmissions(next);
    saveAdmissions(next);
  };

  const handleSaveAdmissionFields = (fields: AdmissionCustomField[]) => {
    setAdmissionFields(fields);
    saveAdmissionFields(fields);
  };

  const handleConfirmAttendance = (record: AttendanceRecord) => {
    const next = upsertAttendanceSafe(record);
    setAttendance(next);
  };

  const handleDeleteAttendance = (id: string) => {
    const next = deleteAttendanceSafe(id);
    setAttendance(next);
  };

  const handleSaveTeacher = (teacher: TeacherProfile, isNew: boolean) => {
    const latest = loadTeachers();
    const next = isNew
      ? [...latest, teacher]
      : latest.map((item) => (item.id === teacher.id ? teacher : item));
    setTeachers(next);
    if (!saveTeachers(next)) {
      notify('ব্রাউজার স্টোরেজ পূর্ণ। ছোট আকারের ছবি ব্যবহার করুন।', 'error');
    }
  };

  const handleDeleteTeacher = (id: string) => {
    const next = loadTeachers().filter((item) => item.id !== id);
    setTeachers(next);
    saveTeachers(next);
  };

  const handleSavePhoto = (photo: SchoolPhoto, isNew: boolean) => {
    const latest = loadGallery();
    const next = isNew
      ? [photo, ...latest]
      : latest.map((item) => (item.id === photo.id ? photo : item));
    setGallery(next);
    if (!saveGallery(next)) {
      notify('ব্রাউজার স্টোরেজ পূর্ণ। ছোট আকারের ছবি ব্যবহার করুন।', 'error');
    }
  };

  const handleDeletePhoto = (id: string) => {
    const next = loadGallery().filter((item) => item.id !== id);
    setGallery(next);
    saveGallery(next);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8F6] text-[#17211B]">
      <PortalHeader
        academyName={settings.academyName}
        logoUrl={settings.logoUrl}
        activeSection={activeSection}
        onNavigate={setActiveSection}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {activeSection === PortalSection.NEWS && (
          <NoticeSection
            settings={settings}
            notices={notices}
            results={results}
            teachers={teachers}
            gallery={gallery}
            onNavigate={setActiveSection}
            onNotify={notify}
          />
        )}

        {activeSection === PortalSection.ADMISSION && (
          <AdmissionSection
            settings={settings}
            customFields={admissionFields}
            existingCount={admissions.length}
            onSubmitApplication={handleSubmitApplication}
            onNotify={notify}
          />
        )}

        {activeSection === PortalSection.ADMIN && (
          <AdminSection
            settings={settings}
            activeAccount={activeAccount}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onSaveSettings={handleSaveSettings}
            notices={notices}
            results={results}
            admissions={admissions}
            admissionFields={admissionFields}
            teachers={teachers}
            gallery={gallery}
            attendance={attendance}
            onAddOrUpdateNotice={handleAddOrUpdateNotice}
            onDeleteNotice={handleDeleteNotice}
            onAddOrUpdateResult={handleAddOrUpdateResult}
            onDeleteResult={handleDeleteResult}
            onUpdateAdmissionStatus={handleUpdateAdmissionStatus}
            onDeleteAdmission={handleDeleteAdmission}
            onSaveAdmissionFields={handleSaveAdmissionFields}
            onConfirmAttendance={handleConfirmAttendance}
            onDeleteAttendance={handleDeleteAttendance}
            onSaveTeacher={handleSaveTeacher}
            onDeleteTeacher={handleDeleteTeacher}
            onSavePhoto={handleSavePhoto}
            onDeletePhoto={handleDeletePhoto}
            onNotify={notify}
          />
        )}
      </main>

      <PortalFooter settings={settings} onNavigate={setActiveSection} />
      <ToastBanner toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

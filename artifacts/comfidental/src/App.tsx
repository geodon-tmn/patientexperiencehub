import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from '@/components/layout';
import HomePage from '@/pages/home';
import { AboutPage, ContactPage, NotFoundPage, PrivacyPage, ServiceDetailPage, ServicesPage } from '@/pages/content';
import { BookPage, ConfirmationPage } from '@/pages/book';
import { LookupPage, ManagePage } from '@/pages/manage';
import { FeedbackPage, IntakePage, WaitlistPage } from '@/pages/release2';

// The staff area is a separate bundle so patients never download it.
const AdminApp = lazy(() => import('@/admin/AdminApp'));

function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<p className="p-8 text-muted">Loading staff area…</p>}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/services/:slug" element={<ServiceDetailPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/book" element={<BookPage />} />
          <Route path="/book/confirmation" element={<ConfirmationPage />} />
          <Route path="/manage" element={<LookupPage />} />
          <Route path="/manage/:token" element={<ManagePage />} />
          <Route path="/manage/:token/intake" element={<IntakePage />} />
          <Route path="/feedback/:token" element={<FeedbackPage />} />
          <Route path="/waitlist" element={<WaitlistPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;

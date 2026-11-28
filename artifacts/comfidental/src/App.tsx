import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { BookingProvider } from '@/context/booking';
import { UiProvider } from '@/context/ui';
import Layout from '@/components/layout';
import HomePage from '@/pages/home';
import { AboutPage, ContactPage, NotFoundPage, PrivacyPage, ServiceDetailPage, ServicesPage } from '@/pages/content';
import { BookPage, ConfirmationPage } from '@/pages/book';

function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <UiProvider>
        <BookingProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/services/:slug" element={<ServiceDetailPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/book" element={<BookPage />} />
              <Route path="/book/confirmation" element={<ConfirmationPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BookingProvider>
      </UiProvider>
    </BrowserRouter>
  );
}

export default App;

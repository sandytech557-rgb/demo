import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { SoundProvider } from './context/SoundContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import PageTransition from './components/PageTransition';
import ScrollManager from './components/ScrollManager';
import HomePage from './pages/HomePage';

const HackathonDetailsPage = lazy(() => import('./pages/HackathonDetailsPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const StudentDashboardPage = lazy(() => import('./pages/StudentDashboardPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));

function RouteLoader() {
  return (
    <div className="w-full space-y-5 px-4 py-8 sm:px-6 lg:px-10">
      <div className="h-56 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
      <div className="grid gap-5 md:grid-cols-3 xl:grid-cols-4">
        <div className="h-44 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
        <div className="h-44 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
        <div className="h-44 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
        <div className="hidden h-44 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30] xl:block" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SoundProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <ScrollManager />
              <div className="flex min-h-[100dvh] w-full flex-col bg-[#090D18] text-[#F8FAFC]">
                <Navbar />
                <div className="flex flex-1 flex-col">
                  <Suspense fallback={<RouteLoader />}>
                    <PageTransition>
                      <Routes>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/hackathons/:id" element={<HackathonDetailsPage />} />
                        <Route path="/auth" element={<AuthPage />} />
                        <Route path="/dashboard" element={<StudentDashboardPage initialTab="overview" />} />
                        <Route path="/saved" element={<StudentDashboardPage initialTab="saved" />} />
                        <Route path="/profile" element={<StudentDashboardPage initialTab="profile" />} />
                        <Route path="/admin" element={<AdminDashboardPage />} />
                      </Routes>
                    </PageTransition>
                  </Suspense>
                </div>
                <Footer />
              </div>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </SoundProvider>
    </ThemeProvider>
  );
}

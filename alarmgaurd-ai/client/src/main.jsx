import { Component, StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './index.css';
import { AppProvider } from './context/AppContext.jsx';
import { Button, Loading } from './components/ui.jsx';
import Landing from './pages/Landing.jsx';
import { Forgot, Login, Register } from './pages/Auth.jsx';
import { NotFound, Notifications, Settings } from './pages/Shared.jsx';

const pick = (load, name = 'default') => lazy(() => load().then((m) => ({ default: m[name] })));
const PatientArea = pick(() => import('./pages/patient/Area.jsx'));
const PatientDashboard = pick(() => import('./pages/patient/Dashboard.jsx'));
const pp = () => import('./pages/patient/Pages.jsx');
const [Profile, History, Medicines, Emergency, ContactDoctor, JuliPage] = ['Profile', 'History', 'Medicines', 'Emergency', 'ContactDoctor', 'JuliPage'].map((n) => pick(pp, n));
const DoctorArea = pick(() => import('./pages/doctor/Area.jsx'));
const DoctorDashboard = pick(() => import('./pages/doctor/Dashboard.jsx'));
const Emergencies = pick(() => import('./pages/doctor/Emergencies.jsx'));
const [Patients, Assigned] = ['Patients', 'Assigned'].map((n) => pick(() => import('./pages/doctor/Patients.jsx'), n));
const [Certificates, JohnPage, DoctorProfile] = ['Certificates', 'JohnPage', 'DoctorProfile'].map((n) => pick(() => import('./pages/doctor/Tools.jsx'), n));
const Simulation = pick(() => import('./pages/Simulation.jsx'));

class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(e) { console.error(e); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="text-2xl font-extrabold">This screen could not be shown</h1><p className="my-3 text-muted">Reload the page to try again. Your saved data is safe.</p><Button onClick={() => window.location.reload()}>Reload</Button></div></div>;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login portal="patient" />} />
              <Route path="/login/doctor" element={<Login portal="doctor" />} />
              <Route path="/register" element={<Register portal="patient" />} />
              <Route path="/register/doctor" element={<Register portal="doctor" />} />
              <Route path="/forgot-password" element={<Forgot />} />
              <Route path="/simulation" element={<Simulation />} />
              <Route path="/patient" element={<PatientArea />}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<PatientDashboard />} />
                <Route path="profile" element={<Profile />} />
                <Route path="history" element={<History />} />
                <Route path="medicines" element={<Medicines />} />
                <Route path="emergency" element={<Emergency />} />
                <Route path="contact" element={<ContactDoctor />} />
                <Route path="assistant" element={<JuliPage />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="settings" element={<Settings />} />
              </Route>
              <Route path="/doctor" element={<DoctorArea />}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DoctorDashboard />} />
                <Route path="patients" element={<Patients />} />
                <Route path="emergencies" element={<Emergencies />} />
                <Route path="assigned" element={<Assigned />} />
                <Route path="certificates" element={<Certificates />} />
                <Route path="assistant" element={<JohnPage />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="profile" element={<DoctorProfile />} />
                <Route path="settings" element={<Settings />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);

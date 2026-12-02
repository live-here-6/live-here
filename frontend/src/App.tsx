import { Navigate, Route, Routes } from 'react-router';
import HomePage from './pages/HomePage.tsx';
import NotFoundPage from './pages/NotFoundPage.tsx';
import AmenitiesPage from './pages/onboarding/AmenitiesPage.tsx';
import BuildingTypePage from './pages/onboarding/BuildingTypePage.tsx';
import OnboardingLayout from './pages/onboarding/OnboardingLayout.tsx';
import WeightsPage from './pages/onboarding/WeightsPage.tsx';
import WorkplacePage from './pages/onboarding/WorkplacePage.tsx';

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="onboarding" element={<OnboardingLayout />}>
          <Route index element={<Navigate to="workplace" replace />} />
          <Route path="workplace" element={<WorkplacePage />} />
          <Route path="building-type" element={<BuildingTypePage />} />
          <Route path="amenities" element={<AmenitiesPage />} />
          <Route path="weights" element={<WeightsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

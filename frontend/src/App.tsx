import { Navigate, Route, Routes } from 'react-router';
import RequireAuth from './components/RequireAuth.tsx';
import SessionExpiredListener from './components/SessionExpiredListener.tsx';
import AuthCallbackPage from './pages/AuthCallbackPage.tsx';
import CheckLayout from './pages/check/CheckLayout.tsx';
import CheckResultPage from './pages/check/CheckResultPage.tsx';
import HouseInputPage from './pages/check/HouseInputPage.tsx';
import PinPage from './pages/check/PinPage.tsx';
import HomePage from './pages/HomePage.tsx';
import NotFoundPage from './pages/NotFoundPage.tsx';
import AmenitiesPage from './pages/onboarding/AmenitiesPage.tsx';
import BuildingTypePage from './pages/onboarding/BuildingTypePage.tsx';
import MyPage from './pages/mypage/MyPage.tsx';
import OnboardingLayout, {
  CriteriaEditLayout,
} from './pages/onboarding/OnboardingLayout.tsx';
import WeightsPage from './pages/onboarding/WeightsPage.tsx';
import WorkplacePage from './pages/onboarding/WorkplacePage.tsx';
import SavedDetailPage from './pages/saved/SavedDetailPage.tsx';
import SavedListPage from './pages/saved/SavedListPage.tsx';
import StartPage from './pages/StartPage.tsx';

export default function App() {
  return (
    <div className="app">
      <SessionExpiredListener />
      <Routes>
        <Route path="start" element={<StartPage />} />
        <Route path="auth/callback" element={<AuthCallbackPage />} />

        {/* 로그인 필수 (게스트 없음) */}
        <Route element={<RequireAuth />}>
          <Route path="/" element={<HomePage />} />
          <Route path="check" element={<CheckLayout />}>
            <Route index element={<HouseInputPage />} />
            <Route path="pin" element={<PinPage />} />
            <Route path="result" element={<CheckResultPage />} />
          </Route>
          <Route path="saved" element={<SavedListPage />} />
          <Route path="saved/:id" element={<SavedDetailPage />} />
          <Route path="onboarding" element={<OnboardingLayout />}>
            <Route index element={<Navigate to="workplace" replace />} />
            <Route path="workplace" element={<WorkplacePage />} />
            <Route path="building-type" element={<BuildingTypePage />} />
            <Route path="amenities" element={<AmenitiesPage />} />
            <Route path="weights" element={<WeightsPage />} />
          </Route>
          <Route path="mypage" element={<MyPage />} />
          {/* 나의 기준 수정 (M1E1~M1E4): 온보딩 화면을 수정 모드로 쓴다 */}
          <Route path="mypage/criteria" element={<CriteriaEditLayout />}>
            <Route index element={<Navigate to="workplace" replace />} />
            <Route path="workplace" element={<WorkplacePage />} />
            <Route path="building-type" element={<BuildingTypePage />} />
            <Route path="amenities" element={<AmenitiesPage />} />
            <Route path="weights" element={<WeightsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

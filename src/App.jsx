import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import CadreRegister from './pages/CadreRegister';
import PublicReport from './pages/public/PublicReport';
import RestorationReport from './pages/public/RestorationReport';
import SurveyForm from './pages/cadre/SurveyForm';
import SurveyView from './pages/cadre/SurveyView';
import MySurveys from './pages/cadre/MySurveys';
import CadreStats from './pages/cadre/CadreStats';
import CadreDashboard from './pages/cadre/CadreDashboard';
import Restoration from './pages/cadre/Restoration';
import Moratorium from './pages/cadre/Moratorium';
import Dashboard from './pages/admin/Dashboard';
import Admins from './pages/admin/Admins';
import CadreApprovals from './pages/admin/CadreApprovals';
import SurveyRecords from './pages/admin/SurveyRecords';
import Validation from './pages/admin/Validation';
import RestorationRecords from './pages/admin/RestorationRecords';
import MIS from './pages/admin/MIS';

const ADMIN_ROLES = ['state_admin', 'district_admin', 'block_admin'];

function Home() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'cadre' ? '/home' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<CadreRegister />} />
      {/* Public — no login. Renders for anyone, logged in or not. */}
      <Route path="/report" element={<PublicReport />} />
      {/* Restoration progress, public for the same reason /report is. Counts
          only — the API behind it publishes no amounts. */}
      <Route path="/restoration-report" element={<RestorationReport />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Home />
          </ProtectedRoute>
        }
      />

      {/* Cadre shell: mobile-first bottom-nav layout */}
      <Route
        element={
          <ProtectedRoute roles={['cadre']}>
            <Layout />
          </ProtectedRoute>
        }
      >
        {/* Cadre landing page. Deliberately /home, not /dashboard: that path
            already belongs to the admin shell, and two routes on one path would
            send a cadre into the admin guard, which redirects to "/" and loops. */}
        <Route path="/home" element={<CadreDashboard />} />
        <Route path="/restoration" element={<Restoration />} />
        <Route path="/moratorium" element={<Moratorium />} />
        <Route path="/survey/new" element={<SurveyForm />} />
        <Route path="/survey/:id/edit" element={<SurveyForm />} />
        <Route path="/survey/:id/view" element={<SurveyView />} />
        <Route path="/my-surveys" element={<MySurveys />} />
        <Route path="/my-stats" element={<CadreStats />} />
      </Route>

      {/* Admin shell: sidebar layout, State/District/Block Admin */}
      <Route
        element={
          <ProtectedRoute roles={ADMIN_ROLES}>
            <Sidebar />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/records/:districtId?/:blockId?/:gpId?/:villageId?/:shgId?/:memberCode?" element={<SurveyRecords />} />
        {/* Survey validation. All three admin roles share the page; what each
            can do (decide / reset / read-only) is decided inside it and
            re-enforced by the API. */}
        <Route path="/validation" element={<Validation />} />
        {/* Restoration plans, read-only for all three admin roles. The API
            scopes every query from the token, so one route serves all of them. */}
        <Route path="/restoration-plans/:districtId?/:blockId?/:gpId?/:villageId?/:shgId?" element={<RestorationRecords />} />
        {/* "Proceed for Correction" opens the survey form for a Block Admin.
            It needs its own path: /survey/:id/edit is declared in the cadre
            shell above, React Router matches that one first, and its
            ProtectedRoute bounces every non-cadre back to /dashboard — which is
            also why the /survey/:id/edit line below this block never fires. */}
        <Route path="/validation/survey/:id/correct" element={<SurveyForm />} />
        {/* MIS drilldown. The path mirrors /records: District > Block > GP >
            Village > SHG, with the member list as the SHG's leaf. */}
        <Route path="/mis/:districtId?/:blockId?/:gpId?/:villageId?/:shgId?" element={<MIS />} />
        <Route path="/survey/:id/edit" element={<SurveyForm />} />
        {/* Admins section. /admin is the sidebar entry and lands on the first
            tab; the two tabs are real routes so they stay linkable. */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['state_admin']}>
              <Navigate to="/district-admins" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/district-admins"
          element={
            <ProtectedRoute roles={['state_admin']}>
              <Admins targetRole="district_admin" title="District Admins" />
            </ProtectedRoute>
          }
        />
        {/* Both roles: a State Admin reaches this through the Admins tabs, a
            District Admin through their own sidebar entry — scoped server-side
            to their own district either way. */}
        <Route
          path="/block-admins"
          element={
            <ProtectedRoute roles={['state_admin', 'district_admin']}>
              <Admins targetRole="block_admin" title="Block Admins" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cadre-approvals"
          element={
            <ProtectedRoute roles={['block_admin']}>
              <CadreApprovals />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

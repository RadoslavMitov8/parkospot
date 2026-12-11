import { Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/ProtectedRoute'
import { MainLayout } from './layouts/MainLayout'
import { OwnerLayout } from './layouts/OwnerLayout'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { MyReservationsPage } from './pages/MyReservationsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OwnerDashboardPage } from './pages/OwnerDashboardPage'
import { OwnerReservationsPage } from './pages/OwnerReservationsPage'
import { ParkingDetailsPage } from './pages/ParkingDetailsPage'
import { ParkingListPage } from './pages/ParkingListPage'
import { RegisterPage } from './pages/RegisterPage'
import { SpaceAvailabilityPage } from './pages/SpaceAvailabilityPage'
import { SpaceFormPage } from './pages/SpaceFormPage'

export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        {/* Public */}
        <Route index element={<HomePage />} />
        <Route path="parking" element={<ParkingListPage />} />
        <Route path="parking/:id" element={<ParkingDetailsPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />

        {/* Any signed-in user */}
        <Route element={<ProtectedRoute />}>
          <Route path="reservations" element={<MyReservationsPage />} />
        </Route>

        {/* Owners and admins (the same roles the API allows to manage spaces) */}
        <Route element={<ProtectedRoute roles={['Owner', 'Admin']} />}>
          <Route path="owner" element={<OwnerLayout />}>
            <Route index element={<OwnerDashboardPage />} />
            <Route path="reservations" element={<OwnerReservationsPage />} />
            <Route path="spaces/new" element={<SpaceFormPage />} />
            <Route path="spaces/:id/edit" element={<SpaceFormPage />} />
            <Route path="spaces/:id/availability" element={<SpaceAvailabilityPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

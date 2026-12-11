import { CalendarCheck, LayoutDashboard, LogOut, Menu, Search, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

function Logo() {
  return (
    <Link to="/" className="logo" aria-label="ParkingShare - начало">
      <span className="logo-mark" aria-hidden="true">
        P
      </span>
      ParkingShare
    </Link>
  )
}

function Navbar() {
  const { user, logout, hasRole } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  // The mobile menu is open only for the page it was opened on, so it closes by itself after navigating.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === location.pathname

  const linkClass = ({ isActive }: { isActive: boolean }) => `nav-link${isActive ? ' active' : ''}`

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Logo />
        <button
          type="button"
          className="btn btn-secondary btn-sm nav-toggle"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpenOn(open ? null : location.pathname)}
        >
          {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          <span>Меню</span>
        </button>

        <div id="main-nav" className={`nav-panel${open ? ' open' : ''}`}>
          <nav className="nav-links" aria-label="Основна навигация">
            <NavLink to="/" end className={linkClass}>
              Начало
            </NavLink>
            <NavLink to="/parking" className={linkClass}>
              <Search size={16} aria-hidden="true" /> Паркоместа
            </NavLink>
            {user && (
              <NavLink to="/reservations" className={linkClass}>
                <CalendarCheck size={16} aria-hidden="true" /> Моите резервации
              </NavLink>
            )}
            {hasRole('Owner', 'Admin') && (
              <NavLink to="/owner" className={linkClass}>
                <LayoutDashboard size={16} aria-hidden="true" /> Табло на собственика
              </NavLink>
            )}
          </nav>

          <div className="nav-actions">
            {user ? (
              <>
                <span className="nav-user">
                  {user.firstName} {user.lastName}
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                  <LogOut size={16} aria-hidden="true" /> Изход
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary btn-sm">
                  Вход
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Регистрация
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <strong style={{ color: '#fff' }}>ParkingShare</strong>
          <div className="small">Платформа за споделено използване и резервиране на паркоместа.</div>
        </div>
        <div className="small">
          <Link to="/parking">Намери паркомясто</Link> · <Link to="/register">Публикувай паркомясто</Link>
        </div>
        <div className="small">&copy; 2026 ParkingShare</div>
      </div>
    </footer>
  )
}

export function MainLayout() {
  return (
    <>
      <a href="#content" className="skip-link">
        Към съдържанието
      </a>
      <Navbar />
      <main id="content" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </main>
      <Footer />
    </>
  )
}


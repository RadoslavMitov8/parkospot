import { NavLink, Outlet } from 'react-router-dom'

/** Shared frame of the owner area: a title and a small section menu. */
export function OwnerLayout() {
  const linkClass = ({ isActive }: { isActive: boolean }) => `nav-link${isActive ? ' active' : ''}`
  return (
    <div className="container page">
      <div className="page-header">
        <h1>Табло на собственика</h1>
      </div>
      <nav className="sub-nav" aria-label="Раздели на таблото">
        <NavLink to="/owner" end className={linkClass}>
          Моите паркоместа
        </NavLink>
        <NavLink to="/owner/reservations" className={linkClass}>
          Получени резервации
        </NavLink>
      </nav>
      <Outlet />
    </div>
  )
}

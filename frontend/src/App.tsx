import { useEffect, useState } from 'react'
import './index.css'

type ApiStatus = 'checking' | 'online' | 'offline'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5138'

function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking')

  useEffect(() => {
    fetch(`${API_URL}/api/health`)
      .then((response) => setApiStatus(response.ok ? 'online' : 'offline'))
      .catch(() => setApiStatus('offline'))
  }, [])

  return (
    <>
      <header className="navbar">
        <span className="logo">ParkingShare</span>
        <nav>
          <a href="#find">Find parking</a>
          <a href="#list">List your space</a>
        </nav>
        <span className={`status status-${apiStatus}`}>API: {apiStatus}</span>
      </header>

      <main>
        <section className="hero">
          <h1>ParkingShare</h1>
          <p>
            A platform where people with unused parking spaces can rent them out, and
            drivers can easily find and reserve a spot nearby.
          </p>
        </section>

        <div className="cards">
          <section id="find" className="card">
            <h2>Find parking</h2>
            <p>Search and reserve a parking space. Coming soon.</p>
          </section>

          <section id="list" className="card">
            <h2>List your parking space</h2>
            <p>Earn money from your empty space. Coming soon.</p>
          </section>
        </div>
      </main>

      <footer className="footer">ParkingShare &copy; 2026</footer>
    </>
  )
}

export default App

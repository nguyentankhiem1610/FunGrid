import { Navigate, Route, Routes } from 'react-router-dom'
import { isFirebaseConfigured } from './lib/firebase'
import Home from './pages/Home'
import RoomPage from './pages/RoomPage'
import SetupNotice from './pages/SetupNotice'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/room/:roomId" element={isFirebaseConfigured ? <RoomPage /> : <SetupNotice />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

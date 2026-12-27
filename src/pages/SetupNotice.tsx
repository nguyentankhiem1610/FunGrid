import { Link } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'

export function SetupBanner() {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl bg-mai p-4 text-ink">
      <TriangleAlert className="mt-0.5 shrink-0" />
      <div>
        <p className="font-extrabold">Chưa kết nối Firebase</p>
        <p className="text-sm">
          Sao chép <code className="font-bold">.env.example</code> thành <code className="font-bold">.env</code>, điền các giá trị{' '}
          <code className="font-bold">VITE_FIREBASE_*</code> rồi chạy lại. Các bước chi tiết có trong README.md.
        </p>
      </div>
    </div>
  )
}

export default function SetupNotice() {
  return (
    <main className="mx-auto max-w-xl space-y-5 p-6 pt-20">
      <SetupBanner />
      <Link to="/" className="inline-block font-semibold underline">Về trang chủ</Link>
    </main>
  )
}

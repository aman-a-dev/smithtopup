import AdminNav from "@/components/admin/admin-nav"


export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <header className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2">
        <AdminNav />
      </header>
      <main>{children}</main>
    </div>
  )
}
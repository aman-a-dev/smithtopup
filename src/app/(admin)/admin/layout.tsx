import AdminNav from "@/components/admin/admin-nav"

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <main>
      {children}
      <AdminNav />
    </main>
  );
}

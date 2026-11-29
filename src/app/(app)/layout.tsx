import BottomNav from "@/components/common/bottom-nav"

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <main>
      {children}
      <BottomNav />
    </main>
  );
}

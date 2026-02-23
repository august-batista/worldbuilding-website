import Link from "next/link";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { UserNav } from "@/components/shared/UserNav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen flex flex-col">
      <header className="h-12 border-b flex items-center justify-between px-4 shrink-0">
        <Link href="/dashboard" className="font-semibold hover:opacity-80 transition-opacity">
          Thalmund
        </Link>
        <UserNav />
      </header>
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  );
}

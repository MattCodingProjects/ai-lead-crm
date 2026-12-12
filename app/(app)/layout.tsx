import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { MobileNav } from "@/components/shell/mobile-nav";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = { name: session.user.name ?? "" };

  return (
    <div className="flex h-screen bg-page">
      <Sidebar user={user} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav user={user} />
        <Topbar />
        <div className="flex-1 overflow-y-auto bg-page px-4 pb-6 pt-4 lg:px-7 lg:pb-10 lg:pt-6">{children}</div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Masthead from "@/components/Masthead";
import NavLinks, { HomeLink } from "@/components/NavLinks";
import AccountCorner from "@/components/AccountCorner";
import Shell from "@/components/Shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="min-h-screen">
      {/* Shell wraps the masthead too, so the account corner can read saves and the profile. */}
      <Shell guest={!user}>
        <Masthead links={<NavLinks />} home={<HomeLink />}>
          {user ? (
            <AccountCorner name={user.user_metadata?.full_name || user.email || "You"} />
          ) : (
            <Link href="/signup" className="step bg-vermilion text-white rounded-full px-4 py-2 font-medium hover:bg-[#D53A22] whitespace-nowrap">
              Sign up free
            </Link>
          )}
        </Masthead>
        <div className="max-w-6xl mx-auto px-6 pb-24">{children}</div>
      </Shell>
    </main>
  );
}

import { signOut } from "@/auth";

async function doSignOut() {
  "use server";
  await signOut({ redirectTo: "/login" });
}

export default function LogoutPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4">
      <form
        action={doSignOut}
        className="w-full max-w-sm rounded-xl border border-border bg-white p-8 text-center shadow-[0_10px_30px_rgba(0,0,0,0.06)]"
      >
        <div className="mx-auto h-12 w-12 overflow-hidden rounded-lg bg-navy-900">
          <img src="/brand/logo-square.jpeg" alt="Greyline" className="h-full w-full object-cover" />
        </div>
        <p className="mt-5 font-mono text-xs uppercase tracking-widest text-gray-500">
          CRM · Sign out
        </p>
        <h1 className="mt-1 font-serif text-2xl text-ink">Sign out of Greyline?</h1>
        <button
          type="submit"
          className="mt-6 w-full rounded bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-600"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";

async function login(formData: FormData) {
  "use server";
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: "/",
    });
  } catch (err) {
    if (err instanceof AuthError) redirect("/login?error=1");
    throw err; // NEXT_REDIRECT on success must propagate
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-white p-8 shadow-[0_10px_30px_rgba(0,0,0,0.06)]">
        <div className="h-12 w-12 overflow-hidden rounded-lg bg-navy-900">
          {/* Logos are navy-field lockups with no transparent/light variant — a navy tile keeps them legible on the white card. */}
          <img src="/brand/logo-square.jpeg" alt="Greyline" className="h-full w-full object-cover" />
        </div>
        <p className="mt-5 font-mono text-xs uppercase tracking-widest text-gray-500">
          CRM · Sign in
        </p>
        <h1 className="mt-1 font-serif text-3xl text-ink">Greyline</h1>
        {error ? (
          <p aria-live="polite" className="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
            Invalid email or password.
          </p>
        ) : null}
        <form action={login} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
}

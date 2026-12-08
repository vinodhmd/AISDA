import type { Me } from "@/types/auth";

export function PortalDashboard({ me, heading, description }: { me: Me; heading: string; description: string }) {
  return (
    <section className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{heading}</h1>
        <p className="mt-1 text-slate-600">{description}</p>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your permissions</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {me.permissions.map((permission) => (
            <li key={permission} className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">
              {permission}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Permissions are issued by the server. Project-level scope will be enforced once projects are available.
        </p>
      </div>
    </section>
  );
}

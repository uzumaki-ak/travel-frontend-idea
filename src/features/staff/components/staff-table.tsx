import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { formatDateTime, initialsOf } from "@/features/admin-shell/format";
import type { StaffMember } from "../staff.types";

/** One line of access per person, worked out on the server. */
export type StaffRow = StaffMember & { access: string };

/** The staff list: a table on wide screens, cards on phones. Server component. */
export function StaffTable({ rows }: { rows: StaffRow[] }) {
  return (
    <>
      {/* Wide screens */}
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              <Th>Person</Th>
              <Th>Role</Th>
              <Th>Can open</Th>
              <Th>Status</Th>
              <Th>Last login</Th>
              <th className="w-px" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {rows.map((row) => (
              <tr key={row.id} className={`group relative transition-colors hover:bg-fog/50 ${row.active ? "" : "text-moss"}`}>
                <td className="px-5 py-4">
                  <Person row={row} />
                </td>
                <td className="px-5 py-4">
                  <RoleBadge role={row.role} />
                </td>
                <td className="max-w-64 px-5 py-4 text-moss">{row.access}</td>
                <td className="px-5 py-4">
                  <Status row={row} />
                </td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">{row.lastLoginAt ? formatDateTime(row.lastLoginAt) : "Never"}</td>
                <td className="px-5 py-4 text-right">
                  {/* The whole row is clickable through this link's ::after. */}
                  <Link
                    href={`${ADMIN_PATHS.staff}${row.id}/`}
                    className="font-medium whitespace-nowrap text-river after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                  >
                    {row.isYou ? "View" : "Edit"}
                    <span className="sr-only"> {row.name}</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones */}
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={`${ADMIN_PATHS.staff}${row.id}/`} className={`block rounded-2xl border border-ink/10 bg-white p-4 ${row.active ? "" : "text-moss"}`}>
              <Person row={row} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <RoleBadge role={row.role} />
                <Status row={row} />
              </div>
              <p className="mt-3 text-[0.88rem] text-moss">{row.access}</p>
              <p className="mt-1 text-[0.8rem] text-moss">Last login: {row.lastLoginAt ? formatDateTime(row.lastLoginAt) : "Never"}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="label px-5 py-3 font-normal text-moss">{children}</th>;
}

function Person({ row }: { row: StaffRow }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className={`grid size-10 shrink-0 place-items-center rounded-xl text-[0.85rem] font-semibold ${row.active ? "bg-river text-jade" : "bg-fog text-moss"}`}
      >
        {initialsOf(row.name)}
      </span>
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium text-ink">
          <span className="truncate">{row.name}</span>
          {row.isYou ? <span className="label shrink-0 rounded-full bg-jade/40 px-2 py-0.5 text-[0.6rem] text-river">You</span> : null}
        </p>
        <p className="truncate text-[0.85rem] text-moss">{row.email}</p>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: "admin" | "staff" }) {
  return role === "admin" ? (
    <span className="inline-flex rounded-full bg-river px-2.5 py-0.5 text-[0.8rem] font-medium text-cloud">Admin</span>
  ) : (
    <span className="inline-flex rounded-full bg-fog px-2.5 py-0.5 text-[0.8rem] font-medium text-ink">Staff</span>
  );
}

function Status({ row }: { row: StaffRow }) {
  if (!row.active) return <Pill dot="bg-moss/50" text="Inactive" />;
  if (row.mustChangePassword) return <Pill dot="bg-jade ring-1 ring-river/30" text="Temporary password" />;
  return <Pill dot="bg-mandarin" text="Active" />;
}

function Pill({ dot, text }: { dot: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[0.85rem] whitespace-nowrap">
      <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
      {text}
    </span>
  );
}

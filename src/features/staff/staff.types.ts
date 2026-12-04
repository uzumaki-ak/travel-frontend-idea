/**
 * A staff member as the admin's Staff pages and API see them. Never includes the
 * password hash or session details.
 */
export type StaffMember = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff";
  /** Empty for admins (they can do everything). */
  permissions: string[];
  active: boolean;
  /** Still on a temporary password. */
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
  /** True for the admin looking at the list. */
  isYou: boolean;
};

/** Reply after creating a staff member or resetting a password. Shown once; never stored in plain text. */
export type TemporaryPasswordReply = { staff: StaffMember; temporaryPassword: string };

import { requirePagePermission } from "@/lib/auth";
import { UserManagement } from "@/features/users/components/user-management";
import { listUsers } from "@/features/users/queries";

export default async function UsersPage() {
  const actor = await requirePagePermission("users:manage");
  const users = await listUsers();

  return <UserManagement users={users} currentUserId={actor.id} />;
}

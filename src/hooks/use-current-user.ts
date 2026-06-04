import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyRoles } from "@/lib/users.functions";

export function useMyRoles() {
  const fn = useServerFn(getMyRoles);
  return useQuery({
    queryKey: ["my-roles"],
    queryFn: () => fn(),
    staleTime: 60_000,
  });
}

export type AppRole = "admin" | "department_admin" | "course_rep" | "lecturer";

export function hasRole(roles: { role: AppRole }[] | undefined, role: AppRole) {
  return !!roles?.some((r) => r.role === role);
}
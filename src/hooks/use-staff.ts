"use client";

import { useEffect, useMemo, useState } from "react";
import { httpClient } from "@/lib/api/http-client";
import { shouldUseMockAdapter } from "@/lib/api/adapters/adapter-mode";
import { assignableStaffDirectory } from "@/lib/auth/mock-users";
import type { Role } from "@/lib/permissions/permissions";

export interface StaffMember {
  id: string;
  name: string;
  email?: string;
  roles: Role[];
}

export function useStaff() {
  const isMock = shouldUseMockAdapter();
  const [staff, setStaff] = useState<StaffMember[]>(() =>
    isMock ? assignableStaffDirectory() : [],
  );

  useEffect(() => {
    if (isMock) return;
    let cancelled = false;
    httpClient
      .get<{ items: StaffMember[] }>("/api/staff")
      .then((res) => {
        if (!cancelled && Array.isArray(res?.items)) {
          setStaff(res.items);
        }
      })
      .catch(() => {
        // Fallback silently; permission guard prevents unauthorized access
      });
    return () => {
      cancelled = true;
    };
  }, [isMock]);

  const byId = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);

  return {
    staff,
    findStaffById: (id: string | null | undefined) => (id ? byId.get(id) ?? null : null),
  };
}

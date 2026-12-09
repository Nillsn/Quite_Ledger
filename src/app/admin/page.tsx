"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { toast } from "sonner";
import { AdminAuditTab } from "@/components/admin/AdminAuditTab";
import { AdminControlsTab } from "@/components/admin/AdminControlsTab";
import { AdminInvitesTab } from "@/components/admin/AdminInvitesTab";
import { AdminNav, type AdminSectionId } from "@/components/admin/AdminNav";
import { AdminOverviewTab } from "@/components/admin/AdminOverviewTab";
import { AdminTeamTab } from "@/components/admin/AdminTeamTab";
import { CreateAdminModal } from "@/components/admin/CreateAdminModal";
import { EditAdminDrawer } from "@/components/admin/EditAdminDrawer";
import { RemoveAdminModal } from "@/components/admin/RemoveAdminModal";
import { AppShell } from "@/components/layout/AppShell";
import { RoleBadge } from "@/components/RoleBadge";
import { KpiGridSkeleton, ListRowsSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getTodayISODate } from "@/lib/alerts";
import { subscribeAuditLogs } from "@/lib/audit-service";
import {
  subscribeDuePayments,
  toLocalCalendarDate,
} from "@/lib/customerService";
import { getFirebaseDb } from "@/lib/firebase";
import { subscribeSales } from "@/lib/salesService";
import { normalizeMemberRecord, shopPaths } from "@/lib/shop-service";
import { sortMembers } from "@/lib/team-service";
import type {
  AuditLog,
  DuePayment,
  Sale,
  Shop,
  ShopInvite,
  ShopMember,
} from "@/types";

function resolveSectionParam(raw: string | null): AdminSectionId {
  switch (raw) {
    case "overview":
    case "team":
    case "invites":
    case "audit":
    case "controls":
      return raw;
    default:
      return "overview";
  }
}

function AdminWorkspace({
  shop,
  initialSection,
}: {
  shop: Shop;
  initialSection: AdminSectionId;
}) {
  const {
    user,
    userProfile,
    member,
    role,
    isSuperAdmin,
    isOriginalOwner,
    canManageTeam,
    hasPermission,
    updateShop,
    refreshShop,
  } = useAuth();

  const [activeSection, setActiveSection] =
    useState<AdminSectionId>(initialSection);

  const [members, setMembers] = useState<ShopMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);

  const [invites, setInvites] = useState<ShopInvite[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [sales, setSales] = useState<Sale[]>([]);
  const [duePayments, setDuePayments] = useState<DuePayment[]>([]);
  const [opsLoading, setOpsLoading] = useState(true);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);

  // Modals / Drawers
  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<ShopMember | null>(null);
  const [removingMember, setRemovingMember] = useState<ShopMember | null>(null);

  const canAccessAudit = isSuperAdmin || isOriginalOwner;
  const canExportReports = hasPermission("canExportReports");

  const actorUid = user?.uid ?? "";
  const actorName =
    member?.displayName ||
    userProfile?.displayName ||
    user?.displayName ||
    user?.email ||
    "Admin";

  // Members listener
  useEffect(() => {
    const db = getFirebaseDb();
    const unsub = onSnapshot(
      collection(db, shopPaths.members(shop.id)),
      (snap) => {
        const list = snap.docs.map((d) =>
          normalizeMemberRecord(d.data() as Record<string, unknown>, shop)
        );
        setMembers(sortMembers(list));
        setMembersLoading(false);
      },
      (err) => {
        console.error("Admin members listener error:", err);
        toast.error("Could not load team members.");
        setMembersLoading(false);
      }
    );
    return () => unsub();
  }, [shop]);

  // Invites listener
  useEffect(() => {
    const db = getFirebaseDb();
    const q = query(
      collection(db, shopPaths.invites()),
      where("shopId", "==", shop.id)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ShopInvite)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setInvites(list);
        setNowMs(Date.now());
        setInvitesLoading(false);
      },
      (err) => {
        console.error("Admin invites listener error:", err);
        setInvitesLoading(false);
      }
    );
    return () => unsub();
  }, [shop.id]);

  // Sales & DuePayments listeners for Staff Performance dashboard
  useEffect(() => {
    let salesDone = false;
    let duesDone = false;
    const markDone = () => {
      if (salesDone && duesDone) setOpsLoading(false);
    };

    const unsubSales = subscribeSales(
      shop.id,
      (data) => {
        setSales(data);
        salesDone = true;
        markDone();
      },
      () => {
        salesDone = true;
        markDone();
      }
    );

    const unsubDues = subscribeDuePayments(
      shop.id,
      (data) => {
        setDuePayments(data);
        duesDone = true;
        markDone();
      },
      () => {
        duesDone = true;
        markDone();
      }
    );

    return () => {
      unsubSales();
      unsubDues();
    };
  }, [shop.id]);

  // Audit logs listener (Super Admin / Original Owner only per firestore.rules)
  useEffect(() => {
    if (!canAccessAudit) {
      return;
    }
    const unsub = subscribeAuditLogs(
      shop.id,
      (logs) => {
        setAuditLogs(logs);
        setAuditLoading(false);
      },
      (err) => {
        console.error("Audit log listener error:", err);
        setAuditLoading(false);
      },
      300
    );
    return () => unsub();
  }, [shop.id, canAccessAudit]);

  const badges = useMemo(() => {
    const todayISO = getTodayISODate();
    return {
      activeMembers: members.filter((m) => m.status === "active").length,
      disabledMembers: members.filter((m) => m.status === "disabled").length,
      activeInvites: invites.filter(
        (i) => i.status === "active" && new Date(i.expiresAt).getTime() > nowMs
      ).length,
      todayAuditCount: auditLogs.filter(
        (l) => toLocalCalendarDate(l.createdAt) === todayISO
      ).length,
    };
  }, [members, invites, auditLogs, nowMs]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Admin Header */}
      <header className="ql-card flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              Admin Control Center
            </h1>
            <RoleBadge role={role} />
          </div>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Governance, access permissions, staff performance, and audit trail
            for <span className="font-semibold text-slate-800">{shop.name}</span>.
          </p>
        </div>

        {!canManageTeam && (
          <div className="flex items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50/80 px-3.5 py-2 text-xs font-medium text-sky-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-sky-600" />
            <span>
              Standard <strong>Admin</strong> mode &mdash; privileged actions are
              read-only.
            </span>
          </div>
        )}
      </header>

      {/* Main Split: Sidebar/Pills + Active Module */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <AdminNav
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          badges={badges}
          canAccessAudit={canAccessAudit}
        />

        <div className="min-w-0 flex-1">
          {activeSection === "overview" && (
            <AdminOverviewTab
              currency={shop.currency || "BDT"}
              loading={membersLoading || opsLoading}
              nowMs={nowMs}
              members={members}
              invites={invites}
              sales={sales}
              duePayments={duePayments}
              auditLogs={auditLogs}
              canManageTeam={canManageTeam}
              canAccessAudit={canAccessAudit}
              onQuickCreateAdmin={() => {
                setActiveSection("team");
                setCreateAdminOpen(true);
              }}
              onQuickGenerateInvite={() => setActiveSection("invites")}
              onQuickExportBackup={() => setActiveSection("controls")}
              onQuickViewAuditLog={() => setActiveSection("audit")}
            />
          )}

          {activeSection === "team" && (
            <AdminTeamTab
              shop={shop}
              members={members}
              loading={membersLoading}
              currentMember={member}
              currentUid={actorUid}
              actorName={actorName}
              actorRole={role}
              canManageTeam={canManageTeam}
              onOpenCreateAdmin={() => setCreateAdminOpen(true)}
              onEditMember={(m) => setEditingMember(m)}
              onRemoveMember={(m) => setRemovingMember(m)}
            />
          )}

          {activeSection === "invites" && (
            <AdminInvitesTab
              shop={shop}
              invites={invites}
              loading={invitesLoading}
              nowMs={nowMs}
              actorUid={actorUid}
              actorEmail={user?.email ?? ""}
              actorName={actorName}
              actorRole={role}
              canManageTeam={canManageTeam}
            />
          )}

          {activeSection === "audit" && (
            <AdminAuditTab
              shop={shop}
              logs={auditLogs}
              loading={canAccessAudit ? auditLoading : false}
              canAccessAudit={canAccessAudit}
              actorUid={actorUid}
              actorName={actorName}
              actorRole={role}
            />
          )}

          {activeSection === "controls" && (
            <AdminControlsTab
              key={`${shop.id}-${shop.updatedAt}`}
              shop={shop}
              members={members}
              currentMember={member}
              canManageTeam={canManageTeam}
              canExportReports={canExportReports}
              actorUid={actorUid}
              actorName={actorName}
              actorRole={role}
              onUpdateShop={updateShop}
            />
          )}
        </div>
      </div>

      {/* Create Admin Modal */}
      {canManageTeam && (
        <CreateAdminModal
          open={createAdminOpen}
          onClose={() => setCreateAdminOpen(false)}
          shop={shop}
          actorUid={actorUid}
          actorName={actorName}
          actorRole={role}
          onCreated={({ autoPromoted }) => {
            if (autoPromoted) {
              void refreshShop();
            }
          }}
        />
      )}

      {/* Edit Admin & Permissions Drawer */}
      <EditAdminDrawer
        key={editingMember?.uid ?? "edit-none"}
        target={editingMember}
        onClose={() => setEditingMember(null)}
        shop={shop}
        actorUid={actorUid}
        actorName={actorName}
        actorRole={role}
      />

      {/* Safe Remove Admin Modal */}
      <RemoveAdminModal
        key={removingMember?.uid ?? "remove-none"}
        target={removingMember}
        onClose={() => setRemovingMember(null)}
        shop={shop}
        actorUid={actorUid}
        actorName={actorName}
        actorRole={role}
      />
    </div>
  );
}

function AdminPageInner() {
  const searchParams = useSearchParams();
  const { shop } = useAuth();
  const initialSection = resolveSectionParam(searchParams.get("tab"));

  if (!shop) {
    return (
      <div className="space-y-4">
        <KpiGridSkeleton count={4} />
        <ListRowsSkeleton rows={4} />
      </div>
    );
  }

  return (
    <AdminWorkspace
      key={`${shop.id}:${initialSection}`}
      shop={shop}
      initialSection={initialSection}
    />
  );
}

export default function AdminPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="space-y-4">
            <KpiGridSkeleton count={4} />
            <ListRowsSkeleton rows={4} />
          </div>
        }
      >
        <AdminPageInner />
      </Suspense>
    </AppShell>
  );
}

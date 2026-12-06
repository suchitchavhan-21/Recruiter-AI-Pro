import React, { useEffect, useState, useCallback } from "react";
import { ShieldAlert, RefreshCw, Users, Activity, CheckCircle2, Ban, UserCheck, Trash2 } from "lucide-react";
import { apiFetch } from "../lib/api";
import { UserProfile } from "../types";
import { formatDisplayDateTime } from "../lib/dateUtils";

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  role: string;
  accountStatus: "active" | "inactive" | "blocked";
  emailVerified: boolean;
  createdAt: string;
  lastLogin?: string | null;
}

interface AdminActivityRow {
  id: string;
  userId: string;
  activityType: string;
  activityName: string;
  description: string;
  timestamp: string;
}

interface AdminPanelProps {
  currentUser: UserProfile;
}

export default function AdminPanel({ currentUser }: AdminPanelProps) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [activities, setActivities] = useState<AdminActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [usersRes, activitiesRes] = await Promise.all([
        apiFetch("/api/admin/users?limit=50&offset=0"),
        apiFetch("/api/admin/activities?limit=50&offset=0")
      ]);
      if (!usersRes.ok) {
        const errBody = await usersRes.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || "Failed to load admin users.");
      }
      const usersJson = await usersRes.json();
      setUsers(Array.isArray(usersJson.users) ? usersJson.users : []);

      if (activitiesRes.ok) {
        const actJson = await activitiesRes.json();
        setActivities(Array.isArray(actJson.activities) ? actJson.activities : []);
      }
    } catch (err: any) {
      setError(err?.message || "Unable to fetch administrative controls.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleStatusChange = async (userId: string, status: "active" | "inactive" | "blocked") => {
    setBusyUserId(userId);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || "Failed to update account status.");
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, accountStatus: status } : u))
      );
      setNotice(data.message || `Account status updated to ${status}.`);
    } catch (err: any) {
      setError(err?.message || "Status update failed.");
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string, email: string) => {
    setBusyUserId(userId);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: "DELETE"
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || "Failed to delete user.");
      }
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setNotice(`Removed user ${email}.`);
    } catch (err: any) {
      setError(err?.message || "User removal failed.");
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--warning)] flex items-center justify-center shrink-0">
            <ShieldAlert className="h-5 w-5" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-lg font-medium text-[var(--text-primary)]">Administrator Console</h2>
            <p className="text-xs text-[var(--text-secondary)] font-mono mt-0.5">
              Authenticated as {currentUser.email} · Manage candidate accounts and inspect audit activity
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          disabled={loading}
          className="h-9 px-4 btn-secondary rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.5} />
          <span>Refresh Console</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs font-mono">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--positive)]/40 text-[var(--positive)] text-xs font-mono flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 rounded-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              <span className="tabular-nums">Registered accounts ({users.length})</span>
            </h3>
          </div>

          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {users.map((u) => {
              const isSelf = u.id === currentUser.id;
              return (
                <div
                  key={u.id}
                  className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-[var(--text-primary)] truncate">{u.fullName}</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--accent-ink)] text-xs font-mono">
                        {u.role}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-mono border bg-[var(--bg-card)] ${
                          u.accountStatus === "active"
                            ? "border-[var(--positive)]/40 text-[var(--positive)]"
                            : "border-[var(--negative)]/40 text-[var(--negative)]"
                        }`}
                      >
                        {u.accountStatus}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] font-mono truncate">{u.email}</p>
                    <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                      Joined {formatDisplayDateTime(u.createdAt)}
                    </p>
                  </div>

                  {!isSelf && (
                    <div className="flex items-center gap-2 shrink-0">
                      {u.accountStatus !== "active" ? (
                        <button
                          type="button"
                          disabled={busyUserId === u.id}
                          onClick={() => handleStatusChange(u.id, "active")}
                          className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--positive)]/40 text-[var(--positive)] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <UserCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Activate</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyUserId === u.id}
                          onClick={() => handleStatusChange(u.id, "blocked")}
                          className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--warning)]/40 text-[var(--warning)] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Ban className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Suspend</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyUserId === u.id}
                        aria-label={`Delete user ${u.email}`}
                        onClick={() => handleDeleteUser(u.id, u.email)}
                        className="p-1.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--negative)]/40 text-[var(--negative)] cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {!loading && users.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono">No registered users returned.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 rounded-xl space-y-4">
          <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
            <span className="tabular-nums">Recent activity ({activities.length})</span>
          </h3>
          <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            {activities.map((act) => (
              <div
                key={act.id}
                className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium font-mono text-[var(--accent-ink)]">{act.activityName}</span>
                  <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                    {formatDisplayDateTime(act.timestamp)}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{act.description}</p>
              </div>
            ))}
            {!loading && activities.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono">No platform activity recorded yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

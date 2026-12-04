import { useEffect, useState } from "react";

type TemplateStatus = "PENDING" | "APPROVED" | "REJECTED";
type SmsTypeOption = "Transactional" | "Promotional" | "OTP";

interface AdminSmsTemplate {
  id: number;
  title: string;
  template_text: string;
  variable_count: number;
  sms_type: SmsTypeOption;
  sender_id: string | null;
  template_id: string | null;
  status: TemplateStatus;
  rejection_reason: string | null;
  submitted_by: number;
  submitted_by_name?: string;
  submitted_by_lastname?: string;
  submitted_by_email?: string;
  submitted_by_contact?: string;
  created_on: string;
}

interface RowDraft {
  template_id: string;
  sender_id: string;
  sms_type: SmsTypeOption;
  rejection_reason: string;
}

export default function SmsTemplateApprovals() {
  const [templates, setTemplates] = useState<AdminSmsTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"" | TemplateStatus>("PENDING");
  const [searchTerm, setSearchTerm] = useState("");
  const [drafts, setDrafts] = useState<Record<number, RowDraft>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ page: "1", limit: "50" });
      if (statusFilter) params.append("status", statusFilter);
      if (searchTerm.trim()) params.append("search", searchTerm.trim());

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/user-communication/sms-templates/admin?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("auth_access_token")}`,
          },
        }
      );

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load SMS templates");
      }

      const list: AdminSmsTemplate[] = Array.isArray(result.data)
        ? result.data
        : [];
      setTemplates(list);

      const nextDrafts: Record<number, RowDraft> = {};
      list.forEach((tpl) => {
        nextDrafts[tpl.id] = {
          template_id: tpl.template_id || "",
          sender_id: tpl.sender_id || "",
          sms_type: tpl.sms_type || "Promotional",
          rejection_reason: tpl.rejection_reason || "",
        };
      });
      setDrafts(nextDrafts);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load SMS templates"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, [statusFilter]);

  const updateDraft = (id: number, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const handleReview = async (id: number, action: "APPROVE" | "REJECT") => {
    const draft = drafts[id];
    try {
      setBusyId(id);
      setError(null);

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/user-communication/sms-templates/${id}/review`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("auth_access_token")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            template_id: draft?.template_id || "",
            sender_id: draft?.sender_id || "",
            sms_type: draft?.sms_type || "Promotional",
            rejection_reason: draft?.rejection_reason || "",
          }),
        }
      );

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update template");
      }

      await fetchTemplates();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update template"
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = (id: number, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const getStatusBadge = (status: TemplateStatus) => {
    switch (status) {
      case "APPROVED":
        return "bg-green-100 text-green-800";
      case "REJECTED":
        return "bg-red-100 text-red-800";
      default:
        return "bg-yellow-100 text-yellow-800";
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-color)]">
            SMS Template Approvals
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Review user-submitted SMS templates, verify on DLT, and approve with optional Template ID.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchTemplates}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Filters */}
      <div className="bg-[var(--bg-card)] p-4 rounded-lg border border-[var(--border-color)] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["PENDING", "APPROVED", "REJECTED", ""] as const).map((st) => (
            <button
              key={st || "ALL"}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                statusFilter === st
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-100 text-[var(--text-secondary)] hover:bg-gray-200"
              }`}
            >
              {st || "ALL"}
            </button>
          ))}
        </div>

        <div className="flex gap-2 w-full sm:w-80">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchTemplates();
            }}
            placeholder="Search title, text, or user..."
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={fetchTemplates}
            className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-100"
          >
            Search
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-[var(--text-secondary)]">
          Loading templates...
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-[var(--bg-card)] p-12 rounded-lg border border-[var(--border-color)] text-center text-[var(--text-secondary)]">
          No SMS templates found.
        </div>
      ) : (
        <div className="space-y-4">
          {templates.map((tpl) => {
            const draft = drafts[tpl.id] || {
              template_id: tpl.template_id || "",
              sender_id: tpl.sender_id || "",
              sms_type: tpl.sms_type || "Promotional",
              rejection_reason: tpl.rejection_reason || "",
            };
            const submitterName =
              `${tpl.submitted_by_name || ""} ${tpl.submitted_by_lastname || ""}`.trim() ||
              `User #${tpl.submitted_by}`;

            return (
              <div
                key={tpl.id}
                className="bg-[var(--bg-card)] p-5 rounded-lg border border-[var(--border-color)] shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-semibold text-[var(--text-color)]">
                        {tpl.title}
                      </h3>
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded-full ${getStatusBadge(
                          tpl.status
                        )}`}
                      >
                        {tpl.status}
                      </span>
                      <span className="px-2 py-0.5 text-xs rounded-full bg-indigo-50 text-indigo-700">
                        {tpl.variable_count} variables
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      Submitted by: <strong>{submitterName}</strong>
                      {tpl.submitted_by_contact
                        ? ` (${tpl.submitted_by_contact})`
                        : tpl.submitted_by_email
                          ? ` (${tpl.submitted_by_email})`
                          : ""}{" "}
                      • {new Date(tpl.created_on).toLocaleString()}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(tpl.id, tpl.template_text)}
                    className="px-3 py-1 text-xs font-medium rounded-md border border-gray-300 hover:bg-gray-100"
                  >
                    {copiedId === tpl.id ? "Copied!" : "Copy Text"}
                  </button>
                </div>

                <div className="p-3 rounded-lg bg-[var(--bg-main)] border border-[var(--border-color)] text-sm text-[var(--text-color)] whitespace-pre-wrap">
                  {tpl.template_text}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Template ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={draft.template_id}
                      onChange={(e) =>
                        updateDraft(tpl.id, { template_id: e.target.value })
                      }
                      placeholder="DLT / BulkSMSPlans ID"
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Sender ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={draft.sender_id}
                      onChange={(e) =>
                        updateDraft(tpl.id, { sender_id: e.target.value })
                      }
                      placeholder="POLSRV"
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      SMS Type
                    </label>
                    <select
                      value={draft.sms_type}
                      onChange={(e) =>
                        updateDraft(tpl.id, {
                          sms_type: e.target.value as SmsTypeOption,
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                    >
                      <option value="Promotional">Promotional</option>
                      <option value="Transactional">Transactional</option>
                      <option value="OTP">OTP</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Rejection Reason (if rejecting)
                    </label>
                    <input
                      type="text"
                      value={draft.rejection_reason}
                      onChange={(e) =>
                        updateDraft(tpl.id, {
                          rejection_reason: e.target.value,
                        })
                      }
                      placeholder="Optional reason"
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyId === tpl.id}
                    onClick={() => handleReview(tpl.id, "REJECT")}
                    className="px-4 py-1.5 text-xs font-medium rounded-lg border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyId === tpl.id}
                    onClick={() => handleReview(tpl.id, "APPROVE")}
                    className="px-4 py-1.5 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    {busyId === tpl.id ? "Saving..." : "Approve"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

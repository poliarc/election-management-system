import { useEffect, useRef, useState } from "react";

export type SmsTypeOption = "Transactional" | "Promotional" | "OTP";
export type SmsEncodingOption = "" | "1" | "2" | "3" | "4";

export interface SmsFormState {
  sms_type: SmsTypeOption;
  sms_encoding: SmsEncodingOption;
  sender: string;
  template_id: string;
}

export interface SmsOptionsPayload {
  sms_type: SmsTypeOption;
  sms_encoding?: "1" | "2" | "3" | "4";
  sender?: string;
  template_id?: string;
}

interface SmsTemplateItem {
  id: number;
  title: string;
  template_text: string;
  variable_count: number;
  sms_type: SmsTypeOption;
  sender_id: string | null;
  template_id: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejection_reason: string | null;
  created_on: string;
}

export const DEFAULT_SMS_FORM_STATE: SmsFormState = {
  sms_type: "Promotional",
  sms_encoding: "",
  sender: "",
  template_id: "",
};

export function buildSmsOptionsPayload(state: SmsFormState): SmsOptionsPayload {
  const payload: SmsOptionsPayload = {
    sms_type: state.sms_type,
  };

  if (state.sms_encoding) {
    payload.sms_encoding = state.sms_encoding;
  }
  if (state.sender.trim()) {
    payload.sender = state.sender.trim();
  }
  if (state.template_id.trim()) {
    payload.template_id = state.template_id.trim();
  }

  return payload;
}

function countVariables(text: string): number {
  return (text.match(/\{#var#\}/gi) || []).length;
}

function renderTemplateWithVars(templateText: string, vars: string[]): string {
  let idx = 0;
  return templateText.replace(/\{#var#\}/gi, () => {
    const val = vars[idx] ?? "";
    idx += 1;
    return val || "{#var#}";
  });
}

interface SmsSettingsPanelProps {
  value: SmsFormState;
  onChange: (next: SmsFormState) => void;
  onMessageChange?: (text: string) => void;
  onTemplateSelectedChange?: (hasSelected: boolean) => void;
}

export default function SmsSettingsPanel({
  value,
  onChange,
  onMessageChange,
  onTemplateSelectedChange,
}: SmsSettingsPanelProps) {
  const [templates, setTemplates] = useState<SmsTemplateItem[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [variableValues, setVariableValues] = useState<string[]>([]);

  const [showRequestForm, setShowRequestForm] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  const [showMyTemplatesTab, setShowMyTemplatesTab] = useState(false);
  const [templateStatusFilter, setTemplateStatusFilter] = useState<
    "ALL" | "APPROVED" | "PENDING" | "REJECTED"
  >("ALL");
  const [reqTitle, setReqTitle] = useState("");
  const [reqText, setReqText] = useState("\nPOLIARC");
  const [reqSmsType, setReqSmsType] = useState<SmsTypeOption>("Promotional");
  const [reqSenderId, setReqSenderId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [requestStatus, setRequestStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const updateField = <K extends keyof SmsFormState>(
    key: K,
    fieldValue: SmsFormState[K]
  ) => {
    onChange({ ...value, [key]: fieldValue });
  };

  const fetchMyTemplates = async () => {
    try {
      setTemplatesLoading(true);
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/user-communication/sms-templates/my`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("auth_access_token")}`,
          },
        }
      );
      const result = await response.json().catch(() => ({}));
      if (response.ok && result.success && Array.isArray(result.data)) {
        setTemplates(result.data);
      }
    } catch {
      // ignore network error; user can still send manual SMS
    } finally {
      setTemplatesLoading(false);
    }
  };

  useEffect(() => {
    fetchMyTemplates();
  }, []);

  const selectedTemplate =
    templates.find((t) => String(t.id) === selectedTemplateId) || null;

  const handleSelectTemplate = (idStr: string) => {
    setSelectedTemplateId(idStr);
    if (!idStr) {
      setVariableValues([]);
      onTemplateSelectedChange?.(false);
      onMessageChange?.("");
      return;
    }

    const tpl = templates.find((t) => String(t.id) === idStr);
    if (!tpl || tpl.status !== "APPROVED") return;

    const varCount = countVariables(tpl.template_text);
    const initialVars = Array.from({ length: varCount }, () => "");
    setVariableValues(initialVars);

    onChange({
      ...value,
      sms_type: tpl.sms_type || "Promotional",
      sender: tpl.sender_id || value.sender,
      template_id: tpl.template_id || "",
    });

    onTemplateSelectedChange?.(true);
    if (onMessageChange) {
      onMessageChange(renderTemplateWithVars(tpl.template_text, initialVars));
    }
  };

  const handleVariableChange = (index: number, nextVal: string) => {
    const nextVars = [...variableValues];
    nextVars[index] = nextVal;
    setVariableValues(nextVars);

    if (selectedTemplate && onMessageChange) {
      onMessageChange(
        renderTemplateWithVars(selectedTemplate.template_text, nextVars)
      );
    }
  };

  const handleInsertVariable = () => {
    const currentCount = countVariables(reqText);
    if (currentCount >= 5) return;

    const el = textareaRef.current;
    if (el && typeof el.selectionStart === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next =
        reqText.slice(0, start) + "{#var#}" + reqText.slice(end);
      setReqText(next);
      setTimeout(() => {
        el.focus();
        const pos = start + 7;
        el.setSelectionRange(pos, pos);
      }, 0);
    } else {
      setReqText((prev) => (prev ? `${prev} {#var#}` : "{#var#}"));
    }
  };

  const handleStartEditTemplate = (tpl: SmsTemplateItem) => {
    setEditingTemplateId(tpl.id);
    setReqTitle(tpl.title);
    setReqText(tpl.template_text);
    setReqSmsType(tpl.sms_type || "Promotional");
    setReqSenderId(tpl.sender_id || "");
    setRequestStatus(null);
    setShowMyTemplatesTab(false);
    setShowRequestForm(true);
  };

  const handleCancelEdit = () => {
    setEditingTemplateId(null);
    setReqTitle("");
    setReqText("\nPOLIARC");
    setReqSmsType("Promotional");
    setReqSenderId("");
    setRequestStatus(null);
    setShowRequestForm(false);
  };

  const handleSubmitTemplateRequest = async () => {
    const cleanTitle = reqTitle.trim();
    const cleanText = reqText.trim();
    const varCount = countVariables(cleanText);

    if (!cleanTitle) {
      setRequestStatus({ type: "error", text: "Please enter a template title" });
      return;
    }
    if (!cleanText || cleanText === "POLIARC") {
      setRequestStatus({ type: "error", text: "Please enter template text" });
      return;
    }
    if (varCount > 5) {
      setRequestStatus({
        type: "error",
        text: "Maximum 5 variables ({#var#}) are allowed per template",
      });
      return;
    }

    try {
      setSubmitting(true);
      setRequestStatus(null);

      const isEditing = editingTemplateId !== null;
      const url = isEditing
        ? `${import.meta.env.VITE_API_BASE_URL}/api/user-communication/sms-templates/${editingTemplateId}`
        : `${import.meta.env.VITE_API_BASE_URL}/api/user-communication/sms-templates`;

      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("auth_access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: cleanTitle,
          template_text: cleanText,
          sms_type: reqSmsType,
          sender_id: reqSenderId.trim() || undefined,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            (isEditing ? "Failed to update template" : "Failed to submit template")
        );
      }

      setRequestStatus({
        type: "success",
        text: isEditing
          ? "Pending template updated successfully!"
          : "Template submitted! Admin will approve it after DLT verification.",
      });
      setEditingTemplateId(null);
      setReqTitle("");
      setReqText("\nPOLIARC");
      setReqSenderId("");
      setShowRequestForm(false);
      await fetchMyTemplates();
    } catch (err) {
      setRequestStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to submit template",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const reqVarCount = countVariables(reqText);
  const approvedTemplates = templates.filter((t) => t.status === "APPROVED");
  const pendingCount = templates.filter((t) => t.status === "PENDING").length;
  const approvedCount = approvedTemplates.length;
  const rejectedCount = templates.filter((t) => t.status === "REJECTED").length;
  const filteredMyTemplates =
    templateStatusFilter === "ALL"
      ? templates
      : templates.filter((t) => t.status === templateStatusFilter);

  return (
    <div className="mb-4 p-4 rounded-lg border border-indigo-200 bg-indigo-50/40 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-[var(--text-color)]">
          SMS Settings &amp; Templates
        </h4>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchMyTemplates}
            disabled={templatesLoading}
            className="px-2.5 py-1 text-xs font-medium rounded-md border border-indigo-300 bg-[var(--bg-card)] text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
          >
            {templatesLoading ? "Refreshing..." : "Refresh Templates"}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMyTemplatesTab((prev) => {
                const next = !prev;
                if (next) {
                  setShowRequestForm(false);
                  if (selectedTemplateId) {
                    setSelectedTemplateId("");
                    setVariableValues([]);
                    onTemplateSelectedChange?.(false);
                    onMessageChange?.("");
                  }
                }
                return next;
              });
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
              showMyTemplatesTab
                ? "bg-indigo-100 border-indigo-400 text-indigo-800"
                : "border-indigo-300 bg-[var(--bg-card)] text-indigo-700 hover:bg-indigo-50"
            }`}
          >
            {showMyTemplatesTab
              ? "Hide My Templates"
              : `My Templates (${templates.length})`}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowRequestForm((prev) => {
                const next = !prev;
                if (next) {
                  setShowMyTemplatesTab(false);
                  setRequestStatus(null);
                  if (selectedTemplateId) {
                    setSelectedTemplateId("");
                    setVariableValues([]);
                    onTemplateSelectedChange?.(false);
                    onMessageChange?.("");
                  }
                }
                return next;
              });
            }}
            className="px-2.5 py-1 text-xs font-medium rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
          >
            {showRequestForm ? "Close Request" : "+ Request New Template"}
          </button>
        </div>
      </div>

      {requestStatus && !showRequestForm && (
        <div
          className={`px-3 py-2 rounded text-xs ${
            requestStatus.type === "success"
              ? "bg-green-50 border border-green-200 text-green-800"
              : "bg-red-50 border border-red-200 text-red-800"
          }`}
        >
          {requestStatus.text}
        </div>
      )}

      {/* My Templates Status Tab */}
      {showMyTemplatesTab && (
        <div className="p-3 rounded-lg border border-indigo-300 bg-[var(--bg-card)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[var(--text-color)]">
                My Template Requests:
              </span>
              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 font-medium">
                Total: {templates.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 font-medium">
                Approved: {approvedCount}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800 font-medium">
                Pending: {pendingCount}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-medium">
                Rejected: {rejectedCount}
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {(["ALL", "APPROVED", "PENDING", "REJECTED"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTemplateStatusFilter(st)}
                    className={`px-2 py-0.5 text-xs rounded font-medium ${
                      templateStatusFilter === st
                        ? "bg-indigo-600 text-white"
                        : "bg-gray-100 text-[var(--text-secondary)] hover:bg-gray-200"
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          {filteredMyTemplates.length === 0 ? (
            <div className="py-4 text-center text-xs text-[var(--text-secondary)]">
              No templates found in this status.
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-2">
              {filteredMyTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-main)] space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[var(--text-color)]">
                        {tpl.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                          tpl.status === "APPROVED"
                            ? "bg-green-100 text-green-800"
                            : tpl.status === "REJECTED"
                              ? "bg-red-100 text-red-800"
                              : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {tpl.status}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {tpl.sms_type} • {tpl.variable_count} vars
                        {tpl.template_id ? ` • ID: ${tpl.template_id}` : ""}
                      </span>
                    </div>
                    {tpl.status === "APPROVED" && (
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectTemplate(String(tpl.id));
                          setShowMyTemplatesTab(false);
                        }}
                        className="px-2.5 py-0.5 text-[11px] font-medium rounded bg-green-600 text-white hover:bg-green-700"
                      >
                        Use Template
                      </button>
                    )}
                    {tpl.status === "PENDING" && (
                      <button
                        type="button"
                        onClick={() => handleStartEditTemplate(tpl)}
                        className="px-2.5 py-0.5 text-[11px] font-medium rounded bg-amber-500 text-white hover:bg-amber-600"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-color)] whitespace-pre-wrap">
                    {tpl.template_text}
                  </p>
                  {tpl.status === "REJECTED" && tpl.rejection_reason && (
                    <p className="text-[11px] text-red-700">
                      Reason: {tpl.rejection_reason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Request New SMS Template Form */}
      {showRequestForm && (
        <div className="p-3 rounded-lg border border-indigo-300 bg-[var(--bg-card)] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-800">
              {editingTemplateId !== null
                ? "Edit Pending SMS Template (Max 5 variables)"
                : "Submit SMS Template for Approval (Max 5 variables)"}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              Variables: {reqVarCount} / 5
            </span>
          </div>

          {requestStatus && (
            <div
              className={`px-3 py-2 rounded text-xs ${
                requestStatus.type === "success"
                  ? "bg-green-50 border border-green-200 text-green-800"
                  : "bg-red-50 border border-red-200 text-red-800"
              }`}
            >
              {requestStatus.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Template Title *
              </label>
              <input
                type="text"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="e.g. Booth Meeting Invite"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                SMS Type
              </label>
              <select
                value={reqSmsType}
                onChange={(e) => setReqSmsType(e.target.value as SmsTypeOption)}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              >
                <option value="Promotional">Promotional</option>
                <option value="Transactional">Transactional</option>
                <option value="OTP">OTP</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Sender ID (Optional)
              </label>
              <input
                type="text"
                value={reqSenderId}
                onChange={(e) => setReqSenderId(e.target.value)}
                placeholder="Default: POLSRV"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Template Text * (Use {"{#var#}"} for variables)
              </label>
              <button
                type="button"
                onClick={handleInsertVariable}
                disabled={reqVarCount >= 5}
                className="px-2 py-0.5 text-xs font-medium rounded bg-indigo-100 text-indigo-700 hover:bg-indigo-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                + Insert Variable ({"{#var#}"})
              </button>
            </div>
            <textarea
              ref={textareaRef}
              rows={3}
              value={reqText}
              onChange={(e) => setReqText(e.target.value)}
              placeholder="Example: प्रिय {#var#}, आपकी बैठक {#var#} को {#var#} बजे है।"
              maxLength={1600}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            {editingTemplateId !== null && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-gray-100"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="button"
              onClick={handleSubmitTemplateRequest}
              disabled={submitting}
              className="px-4 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting
                ? editingTemplateId !== null
                  ? "Updating..."
                  : "Submitting..."
                : editingTemplateId !== null
                  ? "Update Template"
                  : "Submit Template Request"}
            </button>
          </div>
        </div>
      )}

      {/* Select User's Approved Template */}
      {!showMyTemplatesTab && !showRequestForm && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
            My SMS Templates
          </label>
          <div className="flex gap-2">
            <select
              value={selectedTemplateId}
              onChange={(e) => handleSelectTemplate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="">
                {templatesLoading
                  ? "Loading templates..."
                  : approvedTemplates.length === 0
                    ? "-- No approved templates yet --"
                    : "-- Select Approved Template --"}
              </option>
              {approvedTemplates.map((tpl) => (
                <option key={tpl.id} value={String(tpl.id)}>
                  {tpl.title} ({tpl.variable_count} vars)
                </option>
              ))}
            </select>
            {selectedTemplateId && (
              <button
                type="button"
                onClick={() => handleSelectTemplate("")}
                className="px-2.5 py-1 text-xs border border-gray-300 rounded-lg bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-gray-100 shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
            SMS Type *
          </label>
          <select
            value={value.sms_type}
            onChange={(e) =>
              updateField("sms_type", e.target.value as SmsTypeOption)
            }
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="Promotional">Promotional</option>
            <option value="Transactional">Transactional</option>
            <option value="OTP">OTP</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
            Encoding
          </label>
          <select
            value={value.sms_encoding}
            onChange={(e) =>
              updateField("sms_encoding", e.target.value as SmsEncodingOption)
            }
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="">Auto (Text / Unicode)</option>
            <option value="1">1 - Text</option>
            <option value="2">2 - Unicode</option>
            <option value="3">3 - Flash SMS</option>
            <option value="4">4 - Unicode Flash SMS</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
            Sender ID / Template ID
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={value.sender}
              onChange={(e) => updateField("sender", e.target.value)}
              placeholder="POLSRV"
              className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
            <input
              type="text"
              value={value.template_id}
              onChange={(e) => updateField("template_id", e.target.value)}
              placeholder="Template ID"
              className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Variable Inputs for Selected Approved Template */}
      {selectedTemplate && variableValues.length > 0 && (
        <div className="p-3 rounded-lg border border-green-200 bg-green-50/50 space-y-2">
          <div className="text-xs font-semibold text-green-800">
            Fill Template Variables ({variableValues.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {variableValues.map((varVal, idx) => (
              <div key={idx}>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Variable {idx + 1} ({"{#var#}"})
                </label>
                <input
                  type="text"
                  value={varVal}
                  onChange={(e) => handleVariableChange(idx, e.target.value)}
                  placeholder={`Enter value for variable ${idx + 1}`}
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-green-500 focus:border-green-500"
                />
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

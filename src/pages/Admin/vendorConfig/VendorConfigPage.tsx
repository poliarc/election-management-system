import { useEffect, useState } from "react";

type ChannelType = "SMS" | "WHATSAPP" | "IVR";
type ChannelFormValue = ChannelType | "ALL";

interface PartyOption {
  party_id: number;
  partyName: string;
  partyCode: string;
}

interface StateOption {
  state_id: number;
  stateName: string;
}

interface VendorOption {
  vendor_id: number;
  vendor_code: string;
  vendor_name: string;
  channel: ChannelType;
}

interface PartyConfigRecord {
  id: number;
  party_id: number;
  partyName?: string;
  partyCode?: string;
  state_id: number | null;
  stateName?: string | null;
  channel: ChannelType;
  vendor_code: string;
  credentials_json: Record<string, any>;
  is_active: number;
  updated_on: string;
}

const DEFAULT_CUSTOM_HEADERS = JSON.stringify(
  { "Content-Type": "application/json" },
  null,
  2
);
const DEFAULT_CUSTOM_BODY = JSON.stringify(
  {
    api_key: "{{api_key}}",
    number: "{{number}}",
    message: "{{message}}",
    media_id: "{{media_id}}",
  },
  null,
  2
);

export default function VendorConfigPage() {
  const [parties, setParties] = useState<PartyOption[]>([]);
  const [states, setStates] = useState<StateOption[]>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [configs, setConfigs] = useState<PartyConfigRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [filterPartyId, setFilterPartyId] = useState<string>("");
  const [editingId, setEditingId] = useState<number | null>(null);

  // Form state
  const [partyId, setPartyId] = useState<string>("");
  const [stateId, setStateId] = useState<string>("");
  const [channel, setChannel] = useState<ChannelFormValue>("IVR");
  const [vendorCode, setVendorCode] = useState<string>("BULKSMSPLANS");
  const [isActive, setIsActive] = useState<boolean>(true);

  // BulkSMSPlans fields
  const [apiId, setApiId] = useState("");
  const [apiPassword, setApiPassword] = useState("");
  const [sender, setSender] = useState("");
  const [vendorAccountId, setVendorAccountId] = useState("");

  // Twilio fields
  const [accountSid, setAccountSid] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [twilioPhone, setTwilioPhone] = useState("");
  const [twilioWhatsapp, setTwilioWhatsapp] = useState("");

  // Custom HTTP fields
  const [customUrl, setCustomUrl] = useState("");
  const [customMethod, setCustomMethod] = useState<"POST" | "GET">("POST");
  const [customApiKey, setCustomApiKey] = useState("");
  const [customHeaders, setCustomHeaders] = useState(DEFAULT_CUSTOM_HEADERS);
  const [customBody, setCustomBody] = useState(DEFAULT_CUSTOM_BODY);
  const [successPath, setSuccessPath] = useState("code");
  const [successValue, setSuccessValue] = useState("200");

  const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("auth_access_token")}`,
    "Content-Type": "application/json",
  });

  const fetchAll = async () => {
    try {
      setLoading(true);
      setError(null);
      const query = filterPartyId ? `?party_id=${filterPartyId}` : "";
      const [metaRes, cfgRes] = await Promise.all([
        fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/communication-config/admin/metadata`,
          { headers: authHeaders() }
        ),
        fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/communication-config/admin${query}`,
          { headers: authHeaders() }
        ),
      ]);

      const metaJson = await metaRes.json().catch(() => ({}));
      const cfgJson = await cfgRes.json().catch(() => ({}));

      if (!metaRes.ok || !metaJson.success) {
        throw new Error(metaJson.message || "Failed to load metadata");
      }
      if (!cfgRes.ok || !cfgJson.success) {
        throw new Error(cfgJson.message || "Failed to load configurations");
      }

      setParties(metaJson.data?.parties || []);
      setStates(metaJson.data?.states || []);
      setVendors(metaJson.data?.vendors || []);
      setConfigs(cfgJson.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [filterPartyId]);

  const uniqueVendors = Array.from(
    new Map(
      vendors.map((v) => [
        v.vendor_code,
        { vendor_code: v.vendor_code, vendor_name: v.vendor_name },
      ])
    ).values()
  );

  const resetForm = () => {
    setEditingId(null);
    setStateId("");
    setIsActive(true);
    setApiId("");
    setApiPassword("");
    setSender("");
    setVendorAccountId("");
    setAccountSid("");
    setAuthToken("");
    setTwilioPhone("");
    setTwilioWhatsapp("");
    setCustomUrl("");
    setCustomMethod("POST");
    setCustomApiKey("");
    setCustomHeaders(DEFAULT_CUSTOM_HEADERS);
    setCustomBody(DEFAULT_CUSTOM_BODY);
    setSuccessPath("code");
    setSuccessValue("200");
  };

  const handleEdit = (cfg: PartyConfigRecord) => {
    setEditingId(cfg.id);
    setPartyId(String(cfg.party_id));
    setStateId(cfg.state_id ? String(cfg.state_id) : "");
    setChannel(cfg.channel);
    setVendorCode(cfg.vendor_code);
    setIsActive(cfg.is_active === 1);

    const creds = cfg.credentials_json || {};
    setApiId(creds.api_id || "");
    setApiPassword(creds.api_password || "");
    setSender(creds.sender || "");
    setVendorAccountId(creds.vendor_account_id ? String(creds.vendor_account_id) : "");
    setAccountSid(creds.account_sid || "");
    setAuthToken(creds.auth_token || "");
    setTwilioPhone(creds.phone_number || "");
    setTwilioWhatsapp(creds.whatsapp_number || "");
    setCustomUrl(creds.url || "");
    setCustomMethod((creds.method || "POST") as "POST" | "GET");
    setCustomApiKey(creds.api_key || "");
    setCustomHeaders(
      creds.headers_json
        ? typeof creds.headers_json === "string"
          ? creds.headers_json
          : JSON.stringify(creds.headers_json, null, 2)
        : DEFAULT_CUSTOM_HEADERS
    );
    setCustomBody(
      creds.body_template_json
        ? typeof creds.body_template_json === "string"
          ? creds.body_template_json
          : JSON.stringify(creds.body_template_json, null, 2)
        : DEFAULT_CUSTOM_BODY
    );
    setSuccessPath(creds.success_path || "");
    setSuccessValue(creds.success_value || "");
    setSuccessMsg(null);
    setError(null);
  };

  const handleSave = async () => {
    if (!partyId) {
      setError("Please select a party");
      return;
    }

    let credentials_json: Record<string, any> = {};
    if (vendorCode === "BULKSMSPLANS") {
      credentials_json = {
        ...(apiId.trim() ? { api_id: apiId.trim() } : {}),
        ...(apiPassword.trim() ? { api_password: apiPassword.trim() } : {}),
        ...(sender.trim() ? { sender: sender.trim() } : {}),
        ...(vendorAccountId.trim()
          ? { vendor_account_id: vendorAccountId.trim() }
          : {}),
      };
    } else if (vendorCode === "TWILIO") {
      credentials_json = {
        ...(accountSid.trim() ? { account_sid: accountSid.trim() } : {}),
        ...(authToken.trim() ? { auth_token: authToken.trim() } : {}),
        ...(twilioPhone.trim() ? { phone_number: twilioPhone.trim() } : {}),
        ...(twilioWhatsapp.trim()
          ? { whatsapp_number: twilioWhatsapp.trim() }
          : {}),
      };
    } else if (vendorCode === "CUSTOM_HTTP") {
      if (!customUrl.trim()) {
        setError("Custom HTTP URL is required");
        return;
      }
      credentials_json = {
        url: customUrl.trim(),
        method: customMethod,
        ...(customApiKey.trim() ? { api_key: customApiKey.trim() } : {}),
        ...(sender.trim() ? { sender: sender.trim() } : {}),
        headers_json: customHeaders,
        body_template_json: customBody,
        ...(successPath.trim() ? { success_path: successPath.trim() } : {}),
        ...(successValue.trim() ? { success_value: successValue.trim() } : {}),
      };
    }

    try {
      setSaving(true);
      setError(null);
      setSuccessMsg(null);

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/communication-config/admin`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            id: editingId,
            party_id: Number(partyId),
            state_id: stateId.trim() ? Number(stateId.trim()) : null,
            channel,
            vendor_code: vendorCode,
            credentials_json,
            is_active: isActive,
          }),
        }
      );

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save configuration");
      }

      setSuccessMsg(result.message || "Configuration saved!");
      resetForm();
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save configuration");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (cfg: PartyConfigRecord) => {
    try {
      setError(null);
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/communication-config/admin/${cfg.id}/toggle`,
        {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify({ is_active: cfg.is_active !== 1 }),
        }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update status");
      }
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      setError(null);
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/communication-config/admin/${id}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to delete configuration");
      }
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete configuration");
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-color)]">
          Party Communication &amp; Vendor Config
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Assign SMS, WhatsApp, and IVR vendors, access control, and API credentials per party.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">
          {successMsg}
        </div>
      )}

      {/* Configuration Form */}
      <div className="bg-[var(--bg-card)] p-5 rounded-lg border border-[var(--border-color)] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text-color)]">
            {editingId ? "Edit Party Vendor Config" : "Add / Update Party Vendor Config"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1 text-xs border border-gray-300 rounded-md hover:bg-gray-100"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Party *
            </label>
            <select
              value={partyId}
              onChange={(e) => setPartyId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
            >
              <option value="">-- Select Party --</option>
              {parties.map((p) => (
                <option key={p.party_id} value={String(p.party_id)}>
                  {p.partyName} ({p.partyCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              State (Optional)
            </label>
            <select
              value={stateId}
              onChange={(e) => setStateId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
            >
              <option value="">All States (Default)</option>
              {states.map((st) => (
                <option key={st.state_id} value={String(st.state_id)}>
                  {st.stateName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Channel *
            </label>
            <select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value as ChannelFormValue);
              }}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
            >
              <option value="ALL">ALL (SMS + WhatsApp + IVR)</option>
              <option value="SMS">SMS</option>
              <option value="WHATSAPP">WHATSAPP</option>
              <option value="IVR">IVR</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Vendor *
            </label>
            <select
              value={vendorCode}
              onChange={(e) => setVendorCode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
            >
              {uniqueVendors.length > 0 ? (
                uniqueVendors.map((v) => (
                  <option key={v.vendor_code} value={v.vendor_code}>
                    {v.vendor_name} ({v.vendor_code})
                  </option>
                ))
              ) : (
                <>
                  <option value="BULKSMSPLANS">BulkSMSPlans (BULKSMSPLANS)</option>
                  <option value="TWILIO">Twilio (TWILIO)</option>
                  <option value="CUSTOM_HTTP">Custom HTTP API (CUSTOM_HTTP)</option>
                </>
              )}
            </select>
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-color)] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 text-indigo-600 rounded border-gray-300"
              />
              Channel Access Enabled
            </label>
          </div>
        </div>

        {/* Dynamic Vendor Credentials */}
        {vendorCode === "BULKSMSPLANS" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-lg bg-[var(--bg-main)] border border-[var(--border-color)]">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                API ID
              </label>
              <input
                type="text"
                value={apiId}
                onChange={(e) => setApiId(e.target.value)}
                placeholder="Blank = default .env"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                API Password
              </label>
              <input
                type="text"
                value={apiPassword}
                onChange={(e) => setApiPassword(e.target.value)}
                placeholder="Blank = default .env"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Sender ID (SMS)
              </label>
              <input
                type="text"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="e.g. POLSRV"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Vendor Account ID (IVR)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={vendorAccountId}
                onChange={(e) => setVendorAccountId(e.target.value)}
                placeholder="e.g. 37"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
          </div>
        )}

        {vendorCode === "TWILIO" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-lg bg-[var(--bg-main)] border border-[var(--border-color)]">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Account SID
              </label>
              <input
                type="text"
                value={accountSid}
                onChange={(e) => setAccountSid(e.target.value)}
                placeholder="AC..."
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Auth Token
              </label>
              <input
                type="text"
                value={authToken}
                onChange={(e) => setAuthToken(e.target.value)}
                placeholder="Token"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Twilio Phone Number (SMS)
              </label>
              <input
                type="text"
                value={twilioPhone}
                onChange={(e) => setTwilioPhone(e.target.value)}
                placeholder="+1..."
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Twilio WhatsApp Number
              </label>
              <input
                type="text"
                value={twilioWhatsapp}
                onChange={(e) => setTwilioWhatsapp(e.target.value)}
                placeholder="whatsapp:+1..."
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
              />
            </div>
          </div>
        )}

        {vendorCode === "CUSTOM_HTTP" && (
          <div className="space-y-3 p-4 rounded-lg bg-[var(--bg-main)] border border-[var(--border-color)]">
            <div className="text-xs text-[var(--text-secondary)]">
              Placeholders supported: <code>{"{{number}}"}</code>,{" "}
              <code>{"{{message}}"}</code>, <code>{"{{media_id}}"}</code>,{" "}
              <code>{"{{voice_type}}"}</code>, <code>{"{{sender}}"}</code>,{" "}
              <code>{"{{template_id}}"}</code>, <code>{"{{api_key}}"}</code>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Endpoint URL *
                </label>
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="https://api.vendor.com/send"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  HTTP Method
                </label>
                <select
                  value={customMethod}
                  onChange={(e) => setCustomMethod(e.target.value as "POST" | "GET")}
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                >
                  <option value="POST">POST</option>
                  <option value="GET">GET</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  API Key (Optional)
                </label>
                <input
                  type="text"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="Secret key"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Headers JSON
                </label>
                <textarea
                  rows={4}
                  value={customHeaders}
                  onChange={(e) => setCustomHeaders(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Body Template JSON (for POST)
                </label>
                <textarea
                  rows={4}
                  value={customBody}
                  onChange={(e) => setCustomBody(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Success JSON Path (Optional, e.g. code)
                </label>
                <input
                  type="text"
                  value={successPath}
                  onChange={(e) => setSuccessPath(e.target.value)}
                  placeholder="code"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Expected Success Value (Optional, e.g. 200)
                </label>
                <input
                  type="text"
                  value={successValue}
                  onChange={(e) => setSuccessValue(e.target.value)}
                  placeholder="200"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : editingId ? "Update Config" : "Save Config"}
          </button>
        </div>
      </div>

      {/* Existing Configurations */}
      <div className="bg-[var(--bg-card)] rounded-lg border border-[var(--border-color)] overflow-hidden">
        <div className="p-4 border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[var(--text-color)]">
            Configured Parties ({configs.length})
          </h3>
          <select
            value={filterPartyId}
            onChange={(e) => setFilterPartyId(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)]"
          >
            <option value="">All Parties</option>
            {parties.map((p) => (
              <option key={p.party_id} value={String(p.party_id)}>
                {p.partyName} ({p.partyCode})
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
            Loading configurations...
          </div>
        ) : configs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
            No custom party vendor configs yet. All parties currently use default .env settings.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-[var(--bg-main)]">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase">
                    Party
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase">
                    State
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase">
                    Channel
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase">
                    Vendor
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-[var(--text-secondary)] uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {configs.map((cfg) => (
                  <tr key={cfg.id}>
                    <td className="px-4 py-3 font-medium text-[var(--text-color)]">
                      {cfg.partyName || `Party #${cfg.party_id}`}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {cfg.stateName || (cfg.state_id ? `State #${cfg.state_id}` : "All States")}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800">
                        {cfg.channel}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-color)]">
                      {cfg.vendor_code}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                          cfg.is_active === 1
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {cfg.is_active === 1 ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(cfg)}
                        className="px-2.5 py-1 text-xs rounded border border-gray-300 hover:bg-gray-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(cfg)}
                        className="px-2.5 py-1 text-xs rounded border border-amber-300 text-amber-700 hover:bg-amber-50"
                      >
                        {cfg.is_active === 1 ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cfg.id)}
                        className="px-2.5 py-1 text-xs rounded border border-red-300 text-red-700 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

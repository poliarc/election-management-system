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

interface SmsSettingsPanelProps {
  value: SmsFormState;
  onChange: (next: SmsFormState) => void;
}

export default function SmsSettingsPanel({
  value,
  onChange,
}: SmsSettingsPanelProps) {
  const updateField = <K extends keyof SmsFormState>(
    key: K,
    fieldValue: SmsFormState[K]
  ) => {
    onChange({ ...value, [key]: fieldValue });
  };

  return (
    <div className="mb-4 p-4 rounded-lg border border-indigo-200 bg-indigo-50/40 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-[var(--text-color)]">
          SMS Settings
        </h4>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
            <option value="Transactional">Transactional</option>
            <option value="Promotional">Promotional</option>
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
            Sender ID (Optional)
          </label>
          <input
            type="text"
            value={value.sender}
            onChange={(e) => updateField("sender", e.target.value)}
            placeholder="Default: POLSRV"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
            Template ID (Optional)
          </label>
          <input
            type="text"
            value={value.template_id}
            onChange={(e) => updateField("template_id", e.target.value)}
            placeholder="DLT Template ID"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-[var(--bg-card)] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useMemo, type ChangeEvent } from "react";
import { useAppSelector } from "../../../store/hooks";
import {
  useGetUsersByAssemblyIdQuery,
  useGetUsersByPartyAndStateQuery,
} from "../../../store/api/assemblyApi";
import { useGetProfileQuery } from "../../../store/api/profileApi";
import { useGetAllStateMasterDataQuery } from "../../../store/api/stateMasterApi";
import { useTranslation } from "react-i18next";
import { PhoneCall } from "lucide-react";
import IvrSettingsPanel, {
  buildIvrOptionsPayload,
  DEFAULT_IVR_FORM_STATE,
  validateIvrForm,
  type IvrFormState,
} from "./IvrSettingsPanel";
import SmsSettingsPanel, {
  buildSmsOptionsPayload,
  DEFAULT_SMS_FORM_STATE,
  type SmsFormState,
} from "./SmsSettingsPanel";

type MessageType = "SMS" | "WHATSAPP" | "IVR";
type CommunicationStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "FAILED";

type CommunicationRecord = {
  communication_id: number;
  message_type: MessageType;
  message_content: string;
  recipient_type: "SINGLE" | "MULTIPLE";
  recipient_users: (number | string)[];
  total_recipients: number;
  successful_sends: number;
  failed_sends: number;
  status: CommunicationStatus;
  sent_by: number;
  sent_by_name: string;
  sent_by_lastname: string;
  sent_by_email: string;
  created_on: string;
  updated_on: string;
  delivery_report: Array<{
    recipient: string;
    user_id?: number;
    status: "SUCCESS" | "FAILED";
    timestamp: string;
    error?: string;
  }>;
  error_details: string | null;
};

export default function UserCommunication() {
  const { t } = useTranslation();
  const selectedAssignment = useAppSelector((s) => s.auth.selectedAssignment);
  const { user } = useAppSelector((s) => s.auth);
  const [activeTab, setActiveTab] = useState<"send" | "history">("send");
  const [selectedUsers, setSelectedUsers] = useState<Set<number>>(new Set());
  const [messageType, setMessageType] = useState<MessageType | null>(null);
  const [message, setMessage] = useState("");
  const [ivrOptions, setIvrOptions] = useState<IvrFormState>(
    DEFAULT_IVR_FORM_STATE
  );
  const [smsOptions, setSmsOptions] = useState<SmsFormState>(
    DEFAULT_SMS_FORM_STATE
  );
  const [smsTemplateSelected, setSmsTemplateSelected] = useState(false);
  const [channelConfig, setChannelConfig] = useState<{
    SMS: { enabled: boolean; vendor_code: string };
    WHATSAPP: { enabled: boolean; vendor_code: string };
    IVR: { enabled: boolean; vendor_code: string };
  }>({
    SMS: { enabled: true, vendor_code: "BULKSMSPLANS" },
    WHATSAPP: { enabled: true, vendor_code: "TWILIO" },
    IVR: { enabled: true, vendor_code: "BULKSMSPLANS" },
  });

  useEffect(() => {
    const fetchMyConfig = async () => {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/communication-config/my`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("auth_access_token")}`,
            },
          }
        );
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.success && json.data?.channels) {
          setChannelConfig(json.data.channels);
        }
      } catch {
        // keep defaults
      }
    };
    fetchMyConfig();
  }, []);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(20);

  // Communication history state
  const [communications, setCommunications] = useState<CommunicationRecord[]>(
    [],
  );
  const [communicationsLoading, setCommunicationsLoading] = useState(false);
  const [communicationsError, setCommunicationsError] = useState<string | null>(
    null,
  );
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit] = useState(10);
  const [historyFilters, setHistoryFilters] = useState({
    message_type: "" as "" | MessageType,
    status: "" as "" | CommunicationStatus,
    date_from: "",
    date_to: "",
  });
  const [historyPagination, setHistoryPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  // Get user profile to extract state name and party_id
  const { data: profileData, isLoading: profileLoading } = useGetProfileQuery();

  // Get all state master data to map state name to state_id
  const { data: stateMasterData, isLoading: stateLoading } =
    useGetAllStateMasterDataQuery();

  // 1. Derive Party ID instantly
  const derivedPartyId = useMemo(() => {
    if (user?.partyId) return user.partyId;

    const authUser = localStorage.getItem("auth_user");
    if (authUser) {
      try {
        const parsed = JSON.parse(authUser);
        return parsed.party_id || parsed.partyId || null;
      } catch (error) {
        console.error("Failed to parse auth_user from localStorage:", error);
      }
    }
    return null;
  }, [user]);

  // 2. Derive State ID instantly
  const derivedStateId = useMemo(() => {
    // Try localStorage first
    const authUser = localStorage.getItem("auth_user");
    if (authUser) {
      try {
        const parsedUser = JSON.parse(authUser);
        const possibleStateId =
          parsedUser.state_id || parsedUser.stateId || parsedUser.user_state_id;
        if (possibleStateId) {
          return possibleStateId;
        }
      } catch (error) {
        console.error("Failed to parse auth_user from localStorage:", error);
      }
    }

    // Match profile state with master data
    if (profileData && stateMasterData) {
      const userStateName = profileData.state;
      if (userStateName && userStateName.trim()) {
        let matchingState = stateMasterData.find(
          (state) =>
            state.levelName.toLowerCase().trim() ===
            userStateName.toLowerCase().trim(),
        );

        if (!matchingState) {
          matchingState = stateMasterData.find(
            (state) =>
              state.levelName
                .toLowerCase()
                .includes(userStateName.toLowerCase().trim()) ||
              userStateName
                .toLowerCase()
                .includes(state.levelName.toLowerCase().trim()),
          );
        }

        if (!matchingState) {
          const cleanUserState = userStateName
            .toLowerCase()
            .replace(/\b(state|pradesh)\b/g, "")
            .trim();
          matchingState = stateMasterData.find((state) => {
            const cleanStateName = state.levelName
              .toLowerCase()
              .replace(/\b(state|pradesh)\b/g, "")
              .trim();
            return (
              cleanStateName === cleanUserState ||
              cleanStateName.includes(cleanUserState) ||
              cleanUserState.includes(cleanStateName)
            );
          });
        }

        if (matchingState) {
          return matchingState.stateMasterData_id || matchingState.id;
        } else if (stateMasterData.length > 0) {
          return stateMasterData[0].stateMasterData_id || stateMasterData[0].id;
        }
      }
    }

    return null;
  }, [profileData, stateMasterData]);

  // Fetch communication history
  const fetchCommunications = async () => {
    setCommunicationsLoading(true);
    setCommunicationsError(null);

    try {
      const queryParams = new URLSearchParams({
        page: historyPage.toString(),
        limit: historyLimit.toString(),
      });

      if (historyFilters.message_type) {
        queryParams.append("message_type", historyFilters.message_type);
      }
      if (historyFilters.status) {
        queryParams.append("status", historyFilters.status);
      }
      if (historyFilters.date_from) {
        queryParams.append("date_from", historyFilters.date_from);
      }
      if (historyFilters.date_to) {
        queryParams.append("date_to", historyFilters.date_to);
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL
        }/api/user-communication/my-communications?${queryParams}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem(
              "auth_access_token",
            )}`,
          },
        },
      );

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || t("userCommunication.failedToLoadCommunications"));
      }

      setCommunications(result.data || []);
      setHistoryPagination(
        result.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 },
      );
    } catch (err) {
      setCommunicationsError(
        err instanceof Error ? err.message : t("userCommunication.failedToLoadCommunications"),
      );
    } finally {
      setCommunicationsLoading(false);
    }
  };

  // Load communications when tab changes or filters change
  useEffect(() => {
    if (activeTab === "history") {
      fetchCommunications();
    }
  }, [activeTab, historyPage, historyFilters]);

  // 3. Fetch users with the instantly derived IDs
  const {
    data: partyStateUsersData,
    isLoading: partyStateLoading,
    error: partyStateError,
  } = useGetUsersByPartyAndStateQuery(
    {
      partyId: derivedPartyId || undefined,
      stateId: derivedStateId || undefined,
      page: currentPage,
      limit: pageSize,
      search: searchTerm,
    },
    {
      skip: profileLoading || stateLoading || (!derivedPartyId && !derivedStateId),
      refetchOnMountOrArgChange: true,
    },
  );

  const assemblyId = selectedAssignment?.stateMasterData_id;

  const {
    data: assemblyUsers,
    error: assemblyUsersError,
    isLoading: assemblyUsersLoading,
    isFetching: assemblyDataFetch
  } = useGetUsersByAssemblyIdQuery(
    {
      assemblyId: assemblyId as number,
      page: currentPage,
      limit: pageSize,
      search: searchTerm,
    },
    {
      skip: !assemblyId // prevents invalid API call
    }
  );

  // Assembly users Data
  const assemblyUsersData = assemblyUsers?.users;

  // Use party state users data
  const usersData = partyStateUsersData;
  const isLoading = partyStateLoading;
  const apiError = partyStateError;

  const users = assemblyUsersData || [];
  const pagination = assemblyUsers?.pagination || {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  };

  // Reset page when search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  // Clear selected users when users data changes
  useEffect(() => {
    setSelectedUsers(new Set());
  }, [usersData]);

  const handleUserSelect = (userId: number) => {
    const newSelected = new Set(selectedUsers);
    if (newSelected.has(userId)) {
      newSelected.delete(userId);
    } else {
      newSelected.add(userId);
    }
    setSelectedUsers(newSelected);
  };

  const handleSelectAll = () => {
    if (selectedUsers.size === users.length) {
      setSelectedUsers(new Set());
    } else {
      setSelectedUsers(new Set(users.map((user) => user.user_id)));
    }
  };

  const handleSendMessage = async () => {
    if (!messageType || selectedUsers.size === 0) return;

    const trimmed = message.trim();

    if (messageType === "IVR") {
      const ivrError = validateIvrForm(ivrOptions);
      if (ivrError) {
        setError(ivrError);
        return;
      }
      if (trimmed.length > 1600) {
        setError(t("userCommunication.messageLengthValidation"));
        return;
      }
    } else if (trimmed.length === 0 || trimmed.length > 1600) {
      setError(t("userCommunication.messageLengthValidation"));
      return;
    }

    try {
      setSending(true);
      setError(null);

      const selectedUsersList = users.filter((user) =>
        selectedUsers.has(user.user_id),
      );

      const payload = {
        message_type: messageType,
        message_content:
          trimmed ||
          `IVR Voice Call (Media ID: ${ivrOptions.voice_medias_id.trim()}, Voice Type: ${ivrOptions.voice_type})`,
        recipient_type: selectedUsersList.length > 1 ? "MULTIPLE" : "SINGLE",
        recipient_users: selectedUsersList.map((user) => user.user_id),
        ...(messageType === "IVR"
          ? { ivr_options: buildIvrOptionsPayload(ivrOptions) }
          : {}),
        ...(messageType === "SMS"
          ? { sms_options: buildSmsOptionsPayload(smsOptions) }
          : {}),
      };

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/user-communication/send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem(
              "auth_access_token",
            )}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            result.error ||
            t("userCommunication.failedToSendMessage")
        );
      }

      // Reset form
      setMessage("");
      setIvrOptions(DEFAULT_IVR_FORM_STATE);
      setSmsOptions(DEFAULT_SMS_FORM_STATE);
      setSmsTemplateSelected(false);
      setSelectedUsers(new Set());
      setMessageType(null);
      alert(result.message || t("userCommunication.messageSentSuccessfully"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("userCommunication.anErrorOccurred"));
    } finally {
      setSending(false);
    }
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleSearchChange = (e: ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const handleHistoryFilterChange = (
    key: keyof typeof historyFilters,
    value: string,
  ) => {
    setHistoryFilters((prev) => ({
      ...prev,
      [key]: value,
    }));
    setHistoryPage(1); // Reset to first page when filters change
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const getStatusColor = (status: CommunicationStatus) => {
    switch (status) {
      case "COMPLETED":
        return "bg-green-100 text-green-800";
      case "FAILED":
        return "bg-red-100 text-red-800";
      case "IN_PROGRESS":
        return "bg-yellow-100 text-yellow-800";
      case "PENDING":
        return "bg-gray-100 text-[var(--text-color)]";
      default:
        return "bg-gray-100 text-[var(--text-color)]";
    }
  };

  console.log(assemblyUsersLoading, 'assemblyUsersLoading');


  if (profileLoading || stateLoading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        <p className="ml-3 text-[var(--text-secondary)]">
          {t("userCommunication.loading", {
            what: profileLoading ? t("userCommunication.loadingUserProfile") : t("userCommunication.loadingStateData"),
          })}
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--text-color)]">{t("userCommunication.title")}</h1>
        <p className="text-[var(--text-secondary)] mt-1">
          {t("userCommunication.subtitle")}
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="mb-6">
        <div className="border-b border-[var(--border-color)]">
          <nav className="flex space-x-8">
            <button
              onClick={() => setActiveTab("send")}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === "send"
                  ? "border-indigo-500 text-indigo-600"
                  : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-secondary)] hover:border-gray-300"
                }`}
            >
              {t("userCommunication.tabSendMessage")}
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === "history"
                  ? "border-indigo-500 text-indigo-600"
                  : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-secondary)] hover:border-gray-300"
                }`}
            >
              {t("userCommunication.tabMyCommunications")}
            </button>
          </nav>
        </div>
      </div>

      {/* Missing Data Warning - Only show if critical data is missing */}
      {!derivedPartyId && (
        <div className="mb-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex">
            <svg
              className="h-5 w-5 text-yellow-400"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <div className="ml-3">
              <p className="text-sm text-yellow-800">
                {t("userCommunication.partyInfoNotFound")}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* API Error */}
      {(error ||
        (activeTab === "send" && apiError) ||
        (activeTab === "send" && assemblyUsersError) ||
        (activeTab === "history" && communicationsError)) && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex">
              <svg
                className="h-5 w-5 text-red-400"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
              <div className="ml-3">
                <p className="text-sm text-red-800">
                  {error ||
                    (activeTab === "send" && apiError && "data" in apiError
                      ? (apiError.data as { message?: string })?.message
                      : activeTab === "history" && communicationsError) ||
                    t("userCommunication.anErrorOccurred")}
                </p>
              </div>
            </div>
          </div>
        )}

      {/* Send Message Tab */}
      {activeTab === "send" && (
        <div className="bg-[var(--bg-card)] rounded-lg shadow-sm border border-[var(--border-color)]">
          {/* Message Type Buttons */}
          <div className="p-6 border-b border-[var(--border-color)]">
            <div className="flex flex-col sm:flex-row gap-4">
              {channelConfig.SMS.enabled && (
              <button
                onClick={() => setMessageType("SMS")}
                className={`flex-1 sm:flex-none px-6 py-3 rounded-lg font-medium transition-colors ${messageType === "SMS"
                    ? "bg-indigo-600 text-white"
                    : "bg-[var(--bg-color)] text-[var(--text-secondary)] hover:bg-[var(--text-color)]/5"
                  }`}
              >
                <div className="flex items-center justify-center gap-2">
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                  >
                    <path
                      d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  SMS
                </div>
              </button>
              )}
              {channelConfig.WHATSAPP.enabled && (
              <button
                onClick={() => setMessageType("WHATSAPP")}
                className={`flex-1 sm:flex-none px-6 py-3 rounded-lg font-medium transition-colors ${messageType === "WHATSAPP"
                    ? "bg-green-600 text-white"
                    : "bg-[var(--bg-color)] text-[var(--text-secondary)] hover:bg-[var(--text-color)]/5"
                  }`}
              >
                <div className="flex items-center justify-center gap-2">
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488" />
                  </svg>
                  WhatsApp
                </div>
              </button>
              )}
              {channelConfig.IVR.enabled && (
              <button
                onClick={() => setMessageType("IVR")}
                className={`flex-1 sm:flex-none px-6 py-3 rounded-lg font-medium transition-colors ${messageType === "IVR"
                    ? "bg-purple-600 text-white"
                    : "bg-[var(--bg-color)] text-[var(--text-secondary)] hover:bg-[var(--text-color)]/5"
                  }`}
              >
                <div className="flex items-center justify-center gap-2">
                  <PhoneCall className="h-5 w-5" />
                  IVR Call
                </div>
              </button>
              )}
              {!channelConfig.SMS.enabled && !channelConfig.WHATSAPP.enabled && !channelConfig.IVR.enabled && (
                <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                  Communication channels are disabled for your party. Contact Admin.
                </div>
              )}
            </div>
          </div>

          {/* Message Textarea & IVR Settings */}
          {messageType && (
            <div className="p-6 border-b border-[var(--border-color)]">
              {messageType === "IVR" ? (
                <IvrSettingsPanel
                  value={ivrOptions}
                  onChange={setIvrOptions}
                  vendorCode={channelConfig.IVR.vendor_code}
                />
              ) : (
                <>
                  {messageType === "SMS" && (
                    <SmsSettingsPanel
                      value={smsOptions}
                      onChange={setSmsOptions}
                      onMessageChange={setMessage}
                      onTemplateSelectedChange={setSmsTemplateSelected}
                    />
                  )}
                  {(messageType !== "SMS" || smsTemplateSelected) && (
                    <>
                      <label
                        htmlFor="message"
                        className="block text-sm font-medium text-[var(--text-secondary)] mb-2"
                      >
                        {t("userCommunication.lblMessageContent")}
                      </label>
                      <textarea
                        id="message"
                        rows={4}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none"
                        placeholder={t("userCommunication.phTypeYourMessage", {
                          messageType,
                        })}
                        maxLength={1600}
                      />
                      <div className="mt-2 text-sm text-[var(--text-secondary)]">
                        {t("userCommunication.characterCount", {
                          count: message.length,
                        })}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* Search and Users List */}
          <div className="p-6">
            {/* Search Bar */}
            <div className="mb-4">
              <input
                type="text"
                placeholder={t("userCommunication.phSearchUsers")}
                value={searchTerm}
                onChange={handleSearchChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            {/* Users Header */}
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-[var(--text-color)]">
                {t("userCommunication.selectUsersTotal", { total: pagination.total })}
              </h3>
              {users.length > 0 && (
                <button
                  onClick={handleSelectAll}
                  className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  {selectedUsers.size === users.length
                    ? t("userCommunication.btnDeselectAll")
                    : t("userCommunication.btnSelectAll")}
                </button>
              )}
            </div>

            {/* Loading State */}
            {isLoading || assemblyUsersLoading || assemblyDataFetch ? (
              <div className="text-center py-8">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                <p className="mt-2 text-[var(--text-secondary)]">{t("userCommunication.loadingUsers")}</p>
              </div>
            ) : users.length === 0 ? (
              <div className="text-center py-12">
                <svg
                  className="mx-auto h-12 w-12 text-[var(--text-secondary)]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                  />
                </svg>
                <h3 className="mt-2 text-sm font-medium text-[var(--text-color)]">
                  {t("userCommunication.emptyNoUsersFound")}
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {searchTerm
                    ? t("userCommunication.emptyNoUsersMatch", { searchTerm })
                    : t("userCommunication.emptyNoUsersAvailable")}
                </p>
              </div>
            ) : (
              <>
                {/* Users Table */}
                <div className="border border-[var(--border-color)] rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-[var(--bg-main)]">
                        <tr>
                          <th className="px-4 py-3 text-left">
                            <input
                              type="checkbox"
                              checked={
                                users.length > 0 &&
                                selectedUsers.size === users.length
                              }
                              onChange={handleSelectAll}
                              className="w-4 h-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500"
                              aria-label={t("userCommunication.cbSelectAll")}
                              title={t("userCommunication.cbSelectAll")}
                            />
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">
                            {t("userCommunication.thState")}
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">
                            {t("userCommunication.thDistrict")}
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">
                            {t("userCommunication.thName")}
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">
                            {t("userCommunication.thDesignation")}
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">
                            {t("userCommunication.thPhoneNumber")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-[var(--bg-card)] divide-y divide-gray-200">
                        {users.map((user) => (
                          <tr
                            key={user.user_id}
                            className={`hover:bg-[var(--text-color)]/5 text-[var(--text-secondary)] cursor-pointer transition-colors ${selectedUsers.has(user.user_id)
                                ? " text-[var(--text-secondary)]"
                                : ""
                              }`}
                            onClick={() => handleUserSelect(user.user_id)}
                          >
                            <td className="px-4 py-3 whitespace-nowrap">
                              <input
                                type="checkbox"
                                checked={selectedUsers.has(user.user_id)}
                                onChange={() => handleUserSelect(user.user_id)}
                                className="w-4 h-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500"
                                aria-label={t("userCommunication.cbSelectUser")}
                                title={t("userCommunication.cbSelectUser")}
                              />
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                                {user.stateName}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm text-[var(--text-secondary)]">
                                {user.districtName}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm font-medium text-[var(--text-color)]">
                                {user.first_name} {user.last_name}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm text-[var(--text-secondary)]">
                                {user.userRole || t("userCommunication.na")}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm text-[var(--text-secondary)]">
                                {user.contact_no}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Responsive Pagination */}
                {pagination.totalPages > 1 && (
                  <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-sm text-[var(--text-secondary)] order-2 sm:order-1">
                      {t("userCommunication.showingResultsRange", {
                        from: (currentPage - 1) * pageSize + 1,
                        to: Math.min(currentPage * pageSize, pagination.total),
                        total: pagination.total,
                      })}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2 order-1 sm:order-2">
                      <button
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage === 1}
                        className="px-2 sm:px-3 py-1 text-sm border border-gray-300 rounded-md hover:bg-[var(--text-color)]/5 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="hidden sm:inline">{t("userCommunication.btnPrevious")}</span>
                        <span className="sm:hidden">‹</span>
                      </button>

                      {/* Mobile: Show only current page and total */}
                      <div className="sm:hidden px-3 py-1 text-sm text-[var(--text-secondary)]">
                        {currentPage} / {pagination.totalPages}
                      </div>

                      {/* Desktop: Show page numbers */}
                      <div className="hidden sm:flex gap-1">
                        {Array.from(
                          { length: Math.min(5, pagination.totalPages) },
                          (_, i) => {
                            let pageNum;
                            if (pagination.totalPages <= 5) {
                              pageNum = i + 1;
                            } else if (currentPage <= 3) {
                              pageNum = i + 1;
                            } else if (
                              currentPage >=
                              pagination.totalPages - 2
                            ) {
                              pageNum = pagination.totalPages - 4 + i;
                            } else {
                              pageNum = currentPage - 2 + i;
                            }

                            if (pageNum < 1 || pageNum > pagination.totalPages)
                              return null;

                            return (
                              <button
                                key={pageNum}
                                onClick={() => handlePageChange(pageNum)}
                                className={`px-3 py-1 text-sm border rounded-md ${currentPage === pageNum
                                    ? "bg-indigo-600 text-white border-indigo-600"
                                    : "border-gray-300 hover:bg-[var(--text-color)]/5"
                                  }`}
                              >
                                {pageNum}
                              </button>
                            );
                          },
                        )}
                      </div>

                      <button
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage === pagination.totalPages}
                        className="px-2 sm:px-3 py-1 text-sm border border-gray-300 rounded-md hover:bg-[var(--text-color)]/5 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="hidden sm:inline">{t("userCommunication.btnNext")}</span>
                        <span className="sm:hidden">›</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Send Button */}
          {messageType &&
            selectedUsers.size > 0 &&
            (messageType === "IVR"
              ? ivrOptions.voice_medias_id.trim().length > 0
              : message.trim().length > 0) && (
            <div className="px-6 py-4 bg-[var(--bg-main)] border-t border-[var(--border-color)] rounded-b-lg">
              <div className="flex items-center justify-between">
                <div className="text-sm text-[var(--text-secondary)]">
                  {selectedUsers.size} user{selectedUsers.size !== 1 ? "s" : ""}{" "}
                  selected
                </div>
                <button
                  onClick={handleSendMessage}
                  disabled={sending}
                  className={`px-6 py-2 rounded-lg font-medium transition-colors ${messageType === "SMS"
                      ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                      : messageType === "WHATSAPP"
                        ? "bg-green-600 hover:bg-green-700 text-white"
                        : "bg-purple-600 hover:bg-purple-700 text-white"
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {sending ? (
                    <div className="flex items-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      {t("userCommunication.sending")}
                    </div>
                  ) : (
                    messageType === "IVR"
                      ? "Send IVR Call"
                      : t("userCommunication.btnSendMessageType", { messageType })
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Communication History Tab */}
      {activeTab === "history" && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-[var(--bg-card)] rounded-lg shadow-sm border border-[var(--border-color)] p-4">
            <h3 className="text-lg font-medium text-[var(--text-color)] mb-4">{t("userCommunication.filtersTitle")}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">
                  {t("userCommunication.filterMessageType")}
                </label>
                <select
                  value={historyFilters.message_type}
                  onChange={(e) =>
                    handleHistoryFilterChange("message_type", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  aria-label={t("userCommunication.filterMessageType")}
                  title={t("userCommunication.filterMessageType")}
                >
                  <option value="">{t("userCommunication.optAllTypes")}</option>
                  <option value="SMS">SMS</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="IVR">IVR Call</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">
                  {t("userCommunication.filterStatus")}
                </label>
                <select
                  value={historyFilters.status}
                  onChange={(e) =>
                    handleHistoryFilterChange("status", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  aria-label={t("userCommunication.filterStatus")}
                  title={t("userCommunication.filterStatus")}
                >
                  <option value="">{t("userCommunication.optAllStatus")}</option>
                  <option value="PENDING">{t("userCommunication.statusPending")}</option>
                  <option value="IN_PROGRESS">{t("userCommunication.statusInProgress")}</option>
                  <option value="COMPLETED">{t("userCommunication.statusCompleted")}</option>
                  <option value="FAILED">{t("userCommunication.statusFailed")}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">
                  {t("userCommunication.filterFromDate")}
                </label>
                <input
                  type="date"
                  value={historyFilters.date_from}
                  onChange={(e) =>
                    handleHistoryFilterChange("date_from", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  aria-label={t("userCommunication.filterFromDate")}
                  title={t("userCommunication.filterFromDate")}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">
                  {t("userCommunication.filterToDate")}
                </label>
                <input
                  type="date"
                  value={historyFilters.date_to}
                  onChange={(e) =>
                    handleHistoryFilterChange("date_to", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  aria-label={t("userCommunication.filterToDate")}
                  title={t("userCommunication.filterToDate")}
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={() => {
                    setHistoryFilters({
                      message_type: "",
                      status: "",
                      date_from: "",
                      date_to: "",
                    });
                    setHistoryPage(1);
                  }}
                  className="w-full px-4 py-2 bg-gray-100 text-[var(--text-secondary)] rounded-lg hover:bg-[var(--text-color)]/5 transition-colors"
                >
                  {t("userCommunication.btnClearFilters")}
                </button>
              </div>
            </div>
          </div>

          {/* Communications List */}
          <div className="bg-[var(--bg-card)] rounded-lg shadow-sm border border-[var(--border-color)]">
            <div className="p-4 border-b border-[var(--border-color)]">
              <h3 className="text-lg font-medium text-[var(--text-color)]">
                {t("userCommunication.myCommunicationsTotal", { total: historyPagination.total || 0 })}
              </h3>
            </div>

            {/* Loading State */}
            {communicationsLoading ? (
              <div className="text-center py-8">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                <p className="mt-2 text-[var(--text-secondary)]">{t("userCommunication.loadingCommunications")}</p>
              </div>
            ) : communicationsError ? (
              <div className="text-center py-8">
                <p className="text-red-600 font-medium">
                  {communicationsError}
                </p>
              </div>
            ) : communications.length === 0 ? (
              <div className="text-center py-12">
                <svg
                  className="mx-auto h-12 w-12 text-[var(--text-secondary)]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
                <h3 className="mt-2 text-sm font-medium text-[var(--text-color)]">
                  {t("userCommunication.emptyNoCommunicationsFound")}
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {t("userCommunication.emptyNoCommunicationsDesc")}
                </p>
              </div>
            ) : (
              <>
                {/* Communications Cards */}
                <div className="p-4 space-y-4">
                  {communications.map((comm) => (
                    <div
                      key={comm.communication_id}
                      className="border border-[var(--border-color)] rounded-lg p-4 hover:shadow-md transition-shadow"
                    >
                      {/* Header */}
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center space-x-3">
                          <div className="flex items-center space-x-2">
                            <span
                              className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${comm.message_type === "SMS"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : comm.message_type === "IVR"
                                    ? "bg-purple-100 text-purple-800"
                                    : "bg-green-100 text-green-800"
                                }`}
                            >
                              {comm.message_type}
                            </span>
                            <span
                              className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(
                                comm.status,
                              )}`}
                            >
                              {comm.status}
                            </span>
                          </div>
                          <div className="text-sm text-[var(--text-secondary)]">
                            {t("userCommunication.recipientSummary", {
                              recipientType: comm.recipient_type,
                              totalRecipients: comm.total_recipients,
                            })}
                          </div>
                        </div>
                        <div className="text-sm text-[var(--text-secondary)]">
                          {formatDate(comm.created_on)}
                        </div>
                      </div>

                      {/* Message Content */}
                      <div className="mb-3">
                        <p className="text-[var(--text-color)] text-sm">
                          {comm.message_content}
                        </p>
                      </div>

                      {/* Delivery Stats */}
                      <div className="flex items-center space-x-4 mb-3 text-sm">
                        <div className="flex items-center space-x-1">
                          <span className="text-green-600 font-semibold">
                            {comm.successful_sends}
                          </span>
                          <span className="text-[var(--text-secondary)]">successful</span>
                        </div>
                        <div className="flex items-center space-x-1">
                          <span className="text-red-600 font-semibold">
                            {comm.failed_sends}
                          </span>
                          <span className="text-[var(--text-secondary)]">failed</span>
                        </div>
                      </div>

                      {/* Delivery Report */}
                      {comm.delivery_report &&
                        comm.delivery_report.length > 0 && (
                          <div className="mt-3">
                            <details className="group">
                              <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-color)]">
                                <svg
                                  className="h-4 w-4 transition-transform group-open:rotate-90"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M9 5l7 7-7 7"
                                  />
                                </svg>
                                View Delivery Report (
                                {comm.delivery_report.length} recipients)
                              </summary>
                              <div className="mt-2 max-h-48 overflow-auto">
                                <div className="space-y-2">
                                  {comm.delivery_report.map((report, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between p-2 bg-[var(--bg-main)] rounded text-xs"
                                    >
                                      <div className="flex items-center space-x-2">
                                        <span className="font-medium">
                                          {report.recipient}
                                        </span>
                                        {report.user_id && (
                                          <span className="text-[var(--text-secondary)]">
                                            (ID: {report.user_id})
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center space-x-2">
                                        <span
                                          className={`inline-flex px-1 py-0.5 rounded text-xs font-semibold ${report.status === "SUCCESS"
                                              ? "bg-green-100 text-green-700"
                                              : "bg-red-100 text-red-700"
                                            }`}
                                        >
                                          {report.status}
                                        </span>
                                        <span className="text-[var(--text-secondary)]">
                                          {formatDate(report.timestamp)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </details>
                          </div>
                        )}

                      {/* Error Details */}
                      {comm.error_details && (
                        <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded text-sm">
                          <strong className="text-red-700">{t("userCommunication.errorLabel")}</strong>{" "}
                          <span className="text-red-600">
                            {comm.error_details}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Pagination */}
                {historyPagination.totalPages > 1 && (
                  <div className="p-4 border-t border-[var(--border-color)]">
                    <div className="flex items-center justify-between">
                      <div className="text-sm text-[var(--text-secondary)]">
                        {t("userCommunication.showingPageOf", {
                          page: historyPagination.page,
                          totalPages: historyPagination.totalPages,
                        })}
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setHistoryPage(historyPage - 1)}
                          disabled={historyPage === 1}
                          className="px-3 py-1 text-sm border border-gray-300 rounded-md hover:bg-[var(--text-color)]/5 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {t("userCommunication.btnPrevious")}
                        </button>
                        <span className="px-3 py-1 text-sm text-[var(--text-secondary)]">
                          {historyPage} / {historyPagination.totalPages}
                        </span>
                        <button
                          onClick={() => setHistoryPage(historyPage + 1)}
                          disabled={
                            historyPage === historyPagination.totalPages
                          }
                          className="px-3 py-1 text-sm border border-gray-300 rounded-md hover:bg-[var(--text-color)]/5 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {t("userCommunication.btnNext")}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ApiError } from "@/lib/api/client";
import { connectMyAIService, disconnectMyAIService, getMyAIConnection, refreshMyAIConnection } from "@/lib/api/ai";
import type { AIProviderId, UserAIConnection } from "@/types/ai";

const PROVIDER_OPTIONS: { value: AIProviderId | "auto"; label: string }[] = [
  { value: "auto", label: "Auto-detect from key (OpenAI, Anthropic, Google Gemini, Augment session JSON)" },
  { value: "augment", label: "Augment (Auggie / Cosmos)" },
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "google_gemini", label: "Google Gemini" },
  { value: "azure_openai", label: "Azure OpenAI" },
  { value: "openai_compatible", label: "OpenAI-compatible (OpenRouter, Groq, xAI, DeepSeek, …)" },
];

const inputClass =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";
const primaryButtonClass =
  "rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2";
const secondaryButtonClass =
  "rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

type Notice = { kind: "success" | "error"; message: string } | null;

const KEY_FILE_MAX_BYTES = 64 * 1024;

interface ExtractedCredentials {
  apiKey: string;
  provider?: AIProviderId;
  baseUrl?: string;
  apiVersion?: string;
  source: string;
}

const ENV_KEYS: { name: string; provider: AIProviderId; baseUrl?: string }[] = [
  { name: "AUGMENT_SESSION_AUTH", provider: "augment" },
  { name: "AUGMENT_API_TOKEN", provider: "augment" },
  { name: "OPENAI_API_KEY", provider: "openai" },
  { name: "ANTHROPIC_API_KEY", provider: "anthropic" },
  { name: "GEMINI_API_KEY", provider: "google_gemini" },
  { name: "GOOGLE_API_KEY", provider: "google_gemini" },
  { name: "AZURE_OPENAI_API_KEY", provider: "azure_openai" },
  { name: "OPENROUTER_API_KEY", provider: "openai_compatible", baseUrl: "https://openrouter.ai/api/v1" },
  { name: "XAI_API_KEY", provider: "openai_compatible", baseUrl: "https://api.x.ai/v1" },
  { name: "DEEPSEEK_API_KEY", provider: "openai_compatible", baseUrl: "https://api.deepseek.com" },
  { name: "GROQ_API_KEY", provider: "openai_compatible", baseUrl: "https://api.groq.com/openai/v1" },
];

const JSON_KEY_FIELDS = ["api_key", "apiKey", "key", "token", "access_token", ...ENV_KEYS.map((k) => k.name)];

const PROVIDER_NAMES: Record<AIProviderId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google_gemini: "Google Gemini",
  azure_openai: "Azure OpenAI",
  openai_compatible: "OpenAI-compatible",
  augment: "Augment",
};

function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function fromAugmentSession(session: Record<string, unknown>, source: string): ExtractedCredentials | null {
  const token = asString(session.accessToken);
  if (!token) return null;
  const tenantURL = asString(session.tenantURL);
  return { apiKey: JSON.stringify({ accessToken: token, tenantURL }), provider: "augment", baseUrl: tenantURL, source };
}

function fromJson(data: unknown): ExtractedCredentials | null {
  if (typeof data === "string") return data.trim() ? { apiKey: data.trim(), source: "JSON value" } : null;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const session = fromAugmentSession(record, "Augment session JSON");
  if (session) return session;
  if (record.AUGMENT_SESSION_AUTH && typeof record.AUGMENT_SESSION_AUTH === "object") {
    return fromAugmentSession(record.AUGMENT_SESSION_AUTH as Record<string, unknown>, "AUGMENT_SESSION_AUTH");
  }
  for (const field of JSON_KEY_FIELDS) {
    const value = asString(record[field]);
    if (!value) continue;
    if (field === "AUGMENT_SESSION_AUTH") return extractCredentials(value);
    const env = ENV_KEYS.find((k) => k.name === field);
    return {
      apiKey: value,
      provider: env?.provider,
      baseUrl: asString(record.base_url) || asString(record.baseURL) || asString(record.endpoint) || env?.baseUrl,
      apiVersion: asString(record.api_version) || asString(record.apiVersion) || undefined,
      source: `"${field}"`,
    };
  }
  return null;
}

function parseEnv(text: string) {
  const values = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    const quoted = value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0]);
    if (quoted) value = value.slice(1, -1);
    if (value) values.set(match[1], value);
  }
  return values;
}

function fromEnv(text: string): ExtractedCredentials | null {
  const values = parseEnv(text);
  for (const env of ENV_KEYS) {
    const value = values.get(env.name);
    if (!value) continue;
    if (env.name === "AUGMENT_SESSION_AUTH") return extractCredentials(value);
    if (env.provider === "augment") {
      return { apiKey: value, provider: "augment", baseUrl: values.get("AUGMENT_API_URL"), source: env.name };
    }
    if (env.provider === "azure_openai") {
      return {
        apiKey: value,
        provider: "azure_openai",
        baseUrl: values.get("AZURE_OPENAI_ENDPOINT"),
        apiVersion: values.get("AZURE_OPENAI_API_VERSION") ?? values.get("OPENAI_API_VERSION"),
        source: env.name,
      };
    }
    return { apiKey: value, provider: env.provider, baseUrl: env.baseUrl, source: env.name };
  }
  return null;
}

function extractCredentials(text: string): ExtractedCredentials | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{") || trimmed.startsWith('"')) {
    try {
      return fromJson(JSON.parse(trimmed));
    } catch {
      return null;
    }
  }
  const env = fromEnv(trimmed);
  if (env) return env;
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#"));
  if (lines.length === 1 && !/\s/.test(lines[0].trim())) return { apiKey: lines[0].trim(), source: "plain text" };
  return null;
}

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    const messages = Object.values(err.fieldErrors).flat();
    if (messages.length) return messages.join(" ");
    if (err.status === 429) return "Too many attempts. Wait a minute and try again.";
    if (err.status !== 500) return err.message;
  }
  return fallback;
}

function formatContext(tokens: number | null) {
  if (!tokens) return "—";
  if (tokens >= 1_000_000) return `${+(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K`;
  return String(tokens);
}

function NoticeMessage({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.kind === "error" ? "alert" : "status"}
      className={
        notice.kind === "error"
          ? "rounded-md bg-red-50 p-3 text-sm text-red-800"
          : "rounded-md bg-green-50 p-3 text-sm text-green-800"
      }
    >
      {notice.message}
    </p>
  );
}

function AugmentSteps() {
  return (
    <div className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-slate-700">
      <p className="font-medium text-slate-900">How to connect Augment</p>
      <p className="mt-2 font-medium">Option A — personal token (any plan)</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5">
        <li>
          Install Auggie: <code className="rounded bg-white px-1">npm install -g @augmentcode/auggie</code>
        </li>
        <li>
          Sign in: <code className="rounded bg-white px-1">auggie auth login</code>
        </li>
        <li>
          Print your session: <code className="rounded bg-white px-1">auggie token print</code>
        </li>
        <li>Copy the whole JSON output and paste it below (the tenant URL is read from it), then Submit.</li>
      </ol>
      <p className="mt-3 font-medium">Option B — service account token (Team / Enterprise admins)</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5">
        <li>
          Open <span className="font-mono">app.augmentcode.com/settings/service-accounts</span> → Add Service Account →
          Add API token.
        </li>
        <li>Copy the token (shown once) and paste it below.</li>
        <li>
          Enter your tenant URL, e.g. <span className="font-mono">https://&lt;tenant&gt;.api.augmentcode.com</span>,
          then Submit.
        </li>
      </ol>
      <p className="mt-3 text-xs text-slate-500">
        Treat this token like a password. It grants access to your Augment account (including Cosmos) and is stored
        encrypted. Use Disconnect to delete it.
      </p>
    </div>
  );
}

function ConnectForm({ onConnected }: { onConnected: (connection: UserAIConnection) => void }) {
  const [provider, setProvider] = useState<AIProviderId | "auto">("auto");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiVersion, setApiVersion] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const needsBaseUrl = provider === "azure_openai" || provider === "openai_compatible";
  const isAugment = provider === "augment";

  function applyCredentials(text: string, origin: string) {
    const found = extractCredentials(text);
    if (!found) {
      setNotice({ kind: "error", message: `Could not find an API key in ${origin}.` });
      return;
    }
    setApiKey(found.apiKey);
    if (found.provider) setProvider(found.provider);
    if (found.baseUrl) setBaseUrl(found.baseUrl);
    if (found.apiVersion) setApiVersion(found.apiVersion);
    const detected = found.provider ? ` Detected provider: ${PROVIDER_NAMES[found.provider]}.` : "";
    setNotice({
      kind: "success",
      message: `API key loaded from ${origin} (${found.source}).${detected} Click Submit to connect.`,
    });
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > KEY_FILE_MAX_BYTES) {
      setNotice({ kind: "error", message: "Key files must be 64 KB or smaller." });
      return;
    }
    try {
      applyCredentials(await file.text(), `"${file.name}"`);
    } catch {
      setNotice({ kind: "error", message: "The file could not be read." });
    }
  }

  async function handlePaste() {
    try {
      applyCredentials(await navigator.clipboard.readText(), "the clipboard");
    } catch {
      setNotice({ kind: "error", message: "Clipboard access was blocked. Click the API key box and press Ctrl+V instead." });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const connection = await connectMyAIService({
        provider,
        api_key: apiKey.trim(),
        base_url: needsBaseUrl || isAugment ? baseUrl.trim() : "",
        api_version: provider === "azure_openai" ? apiVersion.trim() : "",
      });
      setApiKey("");
      onConnected(connection);
    } catch (err) {
      setNotice({ kind: "error", message: errorMessage(err, "Could not connect. Check the key and try again.") });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="byo-provider" className="block text-sm font-medium text-slate-700">
          Service provider
        </label>
        <select
          id="byo-provider"
          value={provider}
          onChange={(e) => setProvider(e.target.value as AIProviderId | "auto")}
          className={inputClass}
        >
          {PROVIDER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {needsBaseUrl && (
        <div className="space-y-1">
          <label htmlFor="byo-base-url" className="block text-sm font-medium text-slate-700">
            Base URL
          </label>
          <input
            id="byo-base-url"
            type="url"
            required
            maxLength={500}
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder={
              provider === "azure_openai" ? "https://<resource>.openai.azure.com" : "https://openrouter.ai/api/v1"
            }
            className={inputClass}
          />
        </div>
      )}
      {isAugment && <AugmentSteps />}
      {isAugment && (
        <div className="space-y-1">
          <label htmlFor="byo-tenant-url" className="block text-sm font-medium text-slate-700">
            Tenant URL <span className="font-normal text-slate-500">(optional if you paste the session JSON)</span>
          </label>
          <input
            id="byo-tenant-url"
            type="url"
            maxLength={500}
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://<tenant>.api.augmentcode.com"
            className={inputClass}
          />
        </div>
      )}
      {provider === "azure_openai" && (
        <div className="space-y-1">
          <label htmlFor="byo-api-version" className="block text-sm font-medium text-slate-700">
            API version <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input
            id="byo-api-version"
            maxLength={32}
            value={apiVersion}
            onChange={(e) => setApiVersion(e.target.value)}
            placeholder="2024-10-21"
            className={inputClass}
          />
        </div>
      )}
      <div className="space-y-1">
        <label htmlFor="byo-api-key" className="block text-sm font-medium text-slate-700">
          {isAugment ? "API token or session JSON" : "API key"}
        </label>
        <input
          id="byo-api-key"
          type="password"
          autoComplete="off"
          required
          maxLength={4096}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={isAugment ? 'Paste the token, or the {"accessToken": …} JSON' : "Paste your API key"}
          className={inputClass}
          aria-describedby="byo-api-key-help"
        />
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={handlePaste} className={secondaryButtonClass}>
            Paste from clipboard
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()} className={secondaryButtonClass}>
            Upload key file
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.env,.txt,.key,text/plain,application/json"
            onChange={handleFile}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
          />
        </div>
        <p id="byo-api-key-help" className="text-xs text-slate-500">
          Type or paste the key, or upload a .json, .env, .txt or .key file (max 64 KB), for example an Augment
          session.json or a .env containing OPENAI_API_KEY. The file is read in your browser; only the key is sent when
          you Submit. The key is verified with the provider, then stored encrypted and never shown again.
        </p>
      </div>
      <NoticeMessage notice={notice} />
      <button type="submit" disabled={submitting} className={primaryButtonClass}>
        {submitting ? "Connecting…" : "Submit"}
      </button>
    </form>
  );
}

function ModelsTable({ connection }: { connection: UserAIConnection }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return connection.models;
    return connection.models.filter(
      (m) =>
        m.id.toLowerCase().includes(query) ||
        m.name.toLowerCase().includes(query) ||
        m.description.toLowerCase().includes(query),
    );
  }, [connection.models, search]);

  return (
    <section aria-labelledby="byo-models-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id="byo-models-heading" className="text-base font-semibold">
          Available models ({connection.models.length})
        </h3>
        <div className="w-full max-w-xs">
          <label htmlFor="byo-model-search" className="sr-only">
            Search models
          </label>
          <input
            id="byo-model-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search models"
            className={inputClass}
          />
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                Model ID
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Name
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Details
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Context
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((model) => (
              <tr key={model.id}>
                <td className="px-4 py-3 font-mono text-xs text-slate-900">{model.id}</td>
                <td className="px-4 py-3 text-slate-700">{model.name && model.name !== model.id ? model.name : "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{model.description || "—"}</td>
                <td className="px-4 py-3 text-slate-700">{formatContext(model.context_window)}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  {connection.models.length === 0
                    ? "The provider returned no models for this key."
                    : `No models match "${search}".`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ConnectedService({
  connection,
  onChange,
  onDisconnected,
}: {
  connection: UserAIConnection;
  onChange: (connection: UserAIConnection) => void;
  onDisconnected: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function handleRefresh() {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await refreshMyAIConnection();
      onChange(updated);
      setNotice({ kind: updated.status === "connected" ? "success" : "error", message: updated.status_message });
    } catch (err) {
      setNotice({ kind: "error", message: errorMessage(err, "Could not refresh models. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    if (!window.confirm("Disconnect this AI service? Your stored API key will be deleted.")) return;
    setBusy(true);
    try {
      await disconnectMyAIService();
      onDisconnected();
    } catch (err) {
      setNotice({ kind: "error", message: errorMessage(err, "Could not disconnect. Try again.") });
      setBusy(false);
    }
  }

  const connected = connection.status === "connected";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-slate-200 bg-slate-50 p-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{connection.provider_label.split(" (")[0]}</span>
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium ${
                connected ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
              }`}
            >
              {connected ? "Connected" : "Failed"}
            </span>
          </div>
          <p className="font-mono text-xs text-slate-500">
            {connection.effective_base_url} · key {connection.api_key_masked}
          </p>
          <p className="text-xs text-slate-600">
            {connection.status_message}
            {connection.last_tested_at && ` (${new Date(connection.last_tested_at).toLocaleString()})`}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={handleRefresh} className={secondaryButtonClass}>
            {busy ? "Working…" : "Refresh models"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDisconnect}
            className={`${secondaryButtonClass} text-red-700`}
          >
            Disconnect
          </button>
        </div>
      </div>
      <NoticeMessage notice={notice} />
      <ModelsTable connection={connection} />
    </div>
  );
}

export function AIAssistant() {
  const [connection, setConnection] = useState<UserAIConnection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    getMyAIConnection()
      .then(setConnection)
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 404)) setError("Unable to load your AI service. Try again.");
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">AI Service</h1>
        <p className="mt-1 text-slate-600">
          Connect your own AI provider account to use its models. AI output is a suggestion until reviewed by a person.
        </p>
      </div>
      <section
        aria-labelledby="byo-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
      >
        <div>
          <h2 id="byo-heading" className="text-lg font-semibold">
            Bring your own AI service
          </h2>
          <p className="text-sm text-slate-600">
            Enter your API key and submit to connect. The models available to your key are listed below.
          </p>
        </div>
        <NoticeMessage notice={notice} />
        {error ? (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        ) : loading ? (
          <p aria-busy="true" className="text-sm text-slate-500">
            Loading…
          </p>
        ) : connection ? (
          <ConnectedService
            connection={connection}
            onChange={setConnection}
            onDisconnected={() => {
              setConnection(null);
              setNotice({ kind: "success", message: "AI service disconnected and API key deleted." });
            }}
          />
        ) : (
          <ConnectForm
            onConnected={(connected) => {
              setConnection(connected);
              setNotice({ kind: "success", message: connected.status_message });
            }}
          />
        )}
      </section>
    </section>
  );
}

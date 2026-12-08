"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiError } from "@/lib/api/client";
import { addMyPhaseTopic, deleteMyPhaseTopic, getMyAIConnection, getMyAIUsage, listMyPhaseTopics } from "@/lib/api/ai";
import type { AIUsageSummary, PhaseTopic, UserAIConnection } from "@/types/ai";

interface Phase {
  name: string;
  goal: string;
  outputs: string[];
  topics: string[];
  models: string[];
}

interface Methodology {
  id: string;
  name: string;
  description: string;
  bestFor: string;
  phases: Phase[];
}

interface Domain {
  id: string;
  name: string;
  methodologies: Methodology[];
}

const DOMAINS: Domain[] = [
  {
    id: "software-development",
    name: "Software Development",
    methodologies: [
      {
        id: "sdlc",
        name: "SDLC (Waterfall)",
        description: "Sequential, sign-off per phase.",
        bestFor: "fixed scope, stable requirements.",
        phases: [
          {
            name: "Planning",
            goal: "Define scope, cost and schedule.",
            outputs: ["Project charter", "Project plan"],
            topics: ["Scope and objectives", "Feasibility study", "Effort and cost estimation", "Risk register"],
            models: ["GPT-6.2 Astra", "Claude Opus 5.5"],
          },
          {
            name: "Requirements Analysis",
            goal: "Capture what the system must do.",
            outputs: ["SRS document", "Traceability matrix"],
            topics: ["Stakeholder interviews", "Functional and non-functional requirements", "Acceptance criteria", "Traceability matrix"],
            models: ["Claude Opus 5.5", "GPT-5.5"],
          },
          {
            name: "Design",
            goal: "Decide how the system will be built.",
            outputs: ["Architecture document", "API and DB schema"],
            topics: ["System architecture", "Database and API design", "UI/UX wireframes", "Security design"],
            models: ["Claude Opus 5.5", "Gemini 4 Carbon", "GPT-6.1 Terra"],
          },
          {
            name: "Implementation",
            goal: "Build the software to the design.",
            outputs: ["Source code", "Unit tests"],
            topics: ["Coding standards", "Module development", "Code review", "Unit tests"],
            models: ["Claude Fable 5.2", "GPT-6.2 Sol", "Claude Sonnet 5.5"],
          },
          {
            name: "Testing",
            goal: "Verify quality against requirements.",
            outputs: ["Test report", "Defect log"],
            topics: ["Test strategy and plan", "Test case generation", "Integration and system testing", "Defect reporting"],
            models: ["Claude Sonnet 5.5", "Claude Haiku 5.5", "GPT-6 Luna"],
          },
          {
            name: "Deployment",
            goal: "Release to production safely.",
            outputs: ["Release package", "Release notes"],
            topics: ["Release plan", "Environment configuration", "Release notes", "Rollback plan"],
            models: ["GPT-6.2 Sol", "GPT-6.1 Terra"],
          },
          {
            name: "Maintenance",
            goal: "Keep the system healthy and improve it.",
            outputs: ["Patches", "Updated documentation"],
            topics: ["Log and incident analysis", "Bug fixes", "Performance tuning", "Documentation updates"],
            models: ["Gemini 3.8 Flash", "Claude Sonnet 5.5"],
          },
        ],
      },
      {
        id: "agile-scrum",
        name: "Agile (Scrum)",
        description: "Time-boxed sprints, frequent feedback.",
        bestFor: "evolving requirements.",
        phases: [
          {
            name: "Product Backlog",
            goal: "Keep a prioritized list of work.",
            outputs: ["Prioritized backlog", "User stories"],
            topics: ["Epics and user stories", "Acceptance criteria", "Backlog refinement", "Prioritization (MoSCoW, WSJF)"],
            models: ["Claude Opus 5.5", "GPT-5.5"],
          },
          {
            name: "Sprint Planning",
            goal: "Commit to a sprint goal and scope.",
            outputs: ["Sprint backlog", "Sprint goal"],
            topics: ["Sprint goal", "Story point estimation", "Task breakdown", "Capacity planning"],
            models: ["GPT-6.2 Astra", "Claude Sonnet 5.5"],
          },
          {
            name: "Sprint Execution",
            goal: "Deliver a shippable increment.",
            outputs: ["Working increment", "Merged pull requests"],
            topics: ["Feature development", "Pair and AI-assisted coding", "Code review", "Automated tests"],
            models: ["Claude Fable 5.2", "GPT-6.2 Sol", "Claude Sonnet 5.5"],
          },
          {
            name: "Daily Stand-up",
            goal: "Synchronize and remove blockers.",
            outputs: ["Blocker list", "Updated burndown"],
            topics: ["Progress summary", "Blockers", "Burndown tracking"],
            models: ["Claude Haiku 5.5", "GPT-6 Luna"],
          },
          {
            name: "Sprint Review",
            goal: "Inspect the increment with stakeholders.",
            outputs: ["Demo", "Feedback items"],
            topics: ["Demo of increment", "Stakeholder feedback", "Backlog updates"],
            models: ["GPT-6.1 Terra", "Claude Sonnet 5.5"],
          },
          {
            name: "Sprint Retrospective",
            goal: "Improve how the team works.",
            outputs: ["Improvement actions"],
            topics: ["What went well / what to improve", "Action items", "Team metrics"],
            models: ["Claude Sonnet 5.5", "Gemini 3.8 Flash"],
          },
        ],
      },
      {
        id: "kanban",
        name: "Kanban",
        description: "Continuous flow with WIP limits.",
        bestFor: "support and maintenance.",
        phases: [
          {
            name: "Backlog",
            goal: "Capture and triage incoming work.",
            outputs: ["Triaged work items"],
            topics: ["Work item intake", "Classification and triage", "Priority and class of service"],
            models: ["Claude Haiku 5.5", "GPT-6 Luna"],
          },
          {
            name: "Ready / To Do",
            goal: "Make work ready to start.",
            outputs: ["Ready work items"],
            topics: ["Definition of ready", "Clarifying requirements", "Dependencies"],
            models: ["Claude Sonnet 5.5", "GPT-5.5"],
          },
          {
            name: "In Progress",
            goal: "Finish work within WIP limits.",
            outputs: ["Completed changes"],
            topics: ["Development within WIP limits", "Pull-based work", "Code review"],
            models: ["GPT-6.2 Sol", "Claude Sonnet 5.5"],
          },
          {
            name: "Review / Testing",
            goal: "Validate work before it is done.",
            outputs: ["Approved items", "Defects"],
            topics: ["Peer review", "Test execution", "Defect logging"],
            models: ["Claude Sonnet 5.5", "Claude Haiku 5.5"],
          },
          {
            name: "Done / Release",
            goal: "Deliver finished work to users.",
            outputs: ["Released items", "Release notes"],
            topics: ["Definition of done", "Deployment", "Release notes"],
            models: ["GPT-6.1 Terra", "GPT-6 Luna"],
          },
          {
            name: "Continuous Improvement",
            goal: "Optimize the flow of work.",
            outputs: ["Flow metrics report", "Improvement actions"],
            topics: ["Cycle time and lead time", "Cumulative flow diagram", "Bottleneck analysis"],
            models: ["Gemini 3.8 Flash", "Claude Opus 5.5"],
          },
        ],
      },
      {
        id: "devops",
        name: "DevOps (CI/CD)",
        description: "Automated build-test-deploy loop.",
        bestFor: "frequent releases.",
        phases: [
          {
            name: "Plan",
            goal: "Prioritize what to deliver next.",
            outputs: ["Roadmap", "Release plan"],
            topics: ["Roadmap", "Issue tracking (JIRA)", "Release planning"],
            models: ["GPT-6.2 Astra", "Claude Opus 5.5"],
          },
          {
            name: "Code",
            goal: "Write and review changes.",
            outputs: ["Reviewed pull requests"],
            topics: ["Branching strategy", "Pull / merge requests", "Code review"],
            models: ["Claude Fable 5.2", "GPT-6.2 Sol"],
          },
          {
            name: "Build",
            goal: "Produce versioned artifacts.",
            outputs: ["Build artifacts"],
            topics: ["Build pipelines", "Dependency management", "Build failure analysis"],
            models: ["GPT-6.2 Sol", "Claude Sonnet 5.5"],
          },
          {
            name: "Test",
            goal: "Validate every change automatically.",
            outputs: ["Test results", "Coverage report"],
            topics: ["Automated unit, API and UI tests", "Test coverage", "Flaky test analysis"],
            models: ["Claude Sonnet 5.5", "Claude Haiku 5.5"],
          },
          {
            name: "Release & Deploy",
            goal: "Ship safely and repeatably.",
            outputs: ["Deployed release", "Change record"],
            topics: ["Infrastructure as code", "Blue/green and canary releases", "Change approvals"],
            models: ["GPT-6.2 Sol", "Gemini 4 Carbon"],
          },
          {
            name: "Operate & Monitor",
            goal: "Run reliably and learn from production.",
            outputs: ["Dashboards", "Incident reports"],
            topics: ["Log and metric analysis", "Incident response", "Root cause analysis"],
            models: ["Gemini 3.8 Flash", "Claude Opus 5.5"],
          },
        ],
      },
      {
        id: "v-model",
        name: "V-Model",
        description: "Each phase paired with a test level.",
        bestFor: "safety-critical, compliance.",
        phases: [
          {
            name: "Requirements ↔ Acceptance Testing",
            goal: "Define and validate business needs.",
            outputs: ["Requirements specification", "UAT plan"],
            topics: ["Business requirements", "User acceptance test cases", "Traceability"],
            models: ["Claude Opus 5.5", "GPT-5.5"],
          },
          {
            name: "System Design ↔ System Testing",
            goal: "Specify and verify the whole system.",
            outputs: ["System specification", "System test plan"],
            topics: ["System specification", "End-to-end test scenarios", "Non-functional testing"],
            models: ["Claude Opus 5.5", "Gemini 4 Carbon"],
          },
          {
            name: "Architecture ↔ Integration Testing",
            goal: "Define and verify component interactions.",
            outputs: ["Architecture document", "Integration tests"],
            topics: ["Component interfaces", "Integration test design", "Contract testing"],
            models: ["GPT-6.2 Astra", "Claude Sonnet 5.5"],
          },
          {
            name: "Module Design ↔ Unit Testing",
            goal: "Specify and verify each module.",
            outputs: ["Module design", "Unit tests"],
            topics: ["Detailed design", "Unit test cases", "Boundary and negative cases"],
            models: ["Claude Sonnet 5.5", "Claude Haiku 5.5"],
          },
          {
            name: "Coding",
            goal: "Implement the modules.",
            outputs: ["Source code", "Static analysis report"],
            topics: ["Implementation", "Static analysis", "Code review"],
            models: ["Claude Fable 5.2", "GPT-6.2 Sol"],
          },
        ],
      },
    ],
  },
];

function normalizeModelName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function AddTopicForm({ phase, inputId, onAdd, onClose }: {
  phase: string;
  inputId: string;
  onAdd: (phase: string, text: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const problem = await onAdd(phase, text);
    setSaving(false);
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-1 pt-0.5">
      <label htmlFor={inputId} className="sr-only">
        New topic for {phase}
      </label>
      <input
        id={inputId}
        autoFocus
        required
        maxLength={100}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
        placeholder="New topic"
        className="min-w-0 flex-1 rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      />
      <button
        type="submit"
        disabled={saving}
        className="rounded bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-60"
      >
        Add
      </button>
      <button type="button" onClick={onClose} className="rounded px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100">
        Cancel
      </button>
      {error && (
        <p role="alert" className="w-full text-[11px] text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}

function PhaseBox({
  phase,
  index,
  models,
  customTopics,
  onAddTopic,
  onRemoveTopic,
}: {
  phase: Phase;
  index: number;
  models: string[] | null;
  customTopics: PhaseTopic[];
  onAddTopic: (phase: string, text: string) => Promise<string | null>;
  onRemoveTopic: (topic: PhaseTopic) => void;
}) {
  const [adding, setAdding] = useState(false);

  return (
    <li className="flex flex-col gap-1.5 rounded-md border border-slate-200 bg-white p-3">
      <h4 className="text-sm font-semibold text-slate-900">
        <span className="text-blue-600">{index + 1}.</span> {phase.name}
      </h4>
      <p className="text-xs italic text-slate-500">{phase.goal}</p>
      <div className="flex-1 space-y-1 text-xs leading-snug text-slate-600">
        <p>
          <span className="font-medium text-slate-700">Topics:</span> {phase.topics.join(" · ")}
        </p>
        {customTopics.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label={`Your topics for ${phase.name}`}>
            {customTopics.map((topic) => (
              <li
                key={topic.id}
                className="flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-900 ring-1 ring-amber-200"
              >
                {topic.text}
                <button
                  type="button"
                  onClick={() => onRemoveTopic(topic)}
                  aria-label={`Remove topic ${topic.text}`}
                  className="rounded px-0.5 text-amber-700 hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  &times;
                </button>
              </li>
            ))}
          </ul>
        )}
        {adding ? (
          <AddTopicForm
            phase={phase.name}
            inputId={`topic-${index}`}
            onAdd={onAddTopic}
            onClose={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="text-[11px] font-medium text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            + Add topic
          </button>
        )}
        <p>
          <span className="font-medium text-slate-700">Outputs:</span> {phase.outputs.join(" · ")}
        </p>
      </div>
      {models === null ? (
        <p className="text-[11px] text-slate-400">Models cleared — AI Service disconnected</p>
      ) : models.length === 0 ? (
        <p className="text-[11px] text-slate-400">No suggested models in your AI Service</p>
      ) : (
        <ul className="flex flex-wrap gap-1" aria-label={`Suggested models for ${phase.name}`}>
          {models.map((model, modelIndex) => (
            <li
              key={model}
              className={
                modelIndex === 0
                  ? "rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800"
                  : "rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              }
            >
              {model}
              {modelIndex === 0 && <span className="sr-only"> (recommended)</span>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function AIConfiguration({ aiServiceHref }: { aiServiceHref: string }) {
  const [domainId, setDomainId] = useState(DOMAINS[0].id);
  const domain = DOMAINS.find((d) => d.id === domainId) ?? DOMAINS[0];
  const [methodologyId, setMethodologyId] = useState(domain.methodologies[0].id);
  const methodology = domain.methodologies.find((m) => m.id === methodologyId) ?? domain.methodologies[0];
  const [connection, setConnection] = useState<UserAIConnection | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [usage, setUsage] = useState<AIUsageSummary | null>(null);

  const loadConnection = useCallback(() => {
    getMyAIUsage()
      .then(setUsage)
      .catch(() => setUsage(null));
    getMyAIConnection()
      .then((result) => {
        setConnection(result);
        setLoadError(false);
      })
      .catch((err) => {
        setConnection(null);
        setLoadError(!(err instanceof ApiError && err.status === 404));
      });
  }, []);

  useEffect(() => {
    loadConnection();
    function handleVisibility() {
      if (document.visibilityState === "visible") loadConnection();
    }
    window.addEventListener("focus", loadConnection);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("focus", loadConnection);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [loadConnection]);

  const connected = connection?.status === "connected";
  const availableModels = useMemo(() => {
    const names = new Set<string>();
    for (const model of connected ? connection.models : []) {
      names.add(normalizeModelName(model.id));
      if (model.name) names.add(normalizeModelName(model.name));
    }
    return names;
  }, [connected, connection]);

  const [topics, setTopics] = useState<PhaseTopic[]>([]);
  const [topicError, setTopicError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listMyPhaseTopics(domain.id, methodology.id)
      .then((result) => {
        if (!cancelled) {
          setTopics(result);
          setTopicError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setTopicError("Unable to load your topics.");
      });
    return () => {
      cancelled = true;
    };
  }, [domain.id, methodology.id]);

  async function handleAddTopic(phase: string, text: string): Promise<string | null> {
    try {
      const created = await addMyPhaseTopic({ domain: domain.id, methodology: methodology.id, phase, text });
      setTopics((current) => [...current, created]);
      return null;
    } catch (err) {
      if (err instanceof ApiError) {
        const messages = Object.values(err.fieldErrors).flat();
        if (messages.length) return messages.join(" ");
      }
      return "Could not add the topic. Try again.";
    }
  }

  async function handleRemoveTopic(topic: PhaseTopic) {
    try {
      await deleteMyPhaseTopic(topic.id);
      setTopics((current) => current.filter((t) => t.id !== topic.id));
      setTopicError(null);
    } catch {
      setTopicError(`Could not remove "${topic.text}". Try again.`);
    }
  }

  function modelsFor(phase: Phase) {
    if (!connected) return null;
    return phase.models.filter((model) => availableModels.has(normalizeModelName(model)));
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">AI Configuration</h1>
          <p className="text-xs text-slate-500">
            Goal, topics, outputs and suggested models per phase. Blue label = recommended; amber = your topics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="ai-domain" className="sr-only">
            Domain
          </label>
          <select
            id="ai-domain"
            value={domainId}
            onChange={(e) => {
              const next = DOMAINS.find((d) => d.id === e.target.value) ?? DOMAINS[0];
              setDomainId(next.id);
              setMethodologyId(next.methodologies[0].id);
            }}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {DOMAINS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <label htmlFor="ai-cycle" className="sr-only">
            Development cycle
          </label>
          <select
            id="ai-cycle"
            value={methodology.id}
            onChange={(e) => setMethodologyId(e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {domain.methodologies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {connection === undefined ? (
            <span aria-busy="true" className="text-xs text-slate-500">
              Checking AI Service…
            </span>
          ) : connected ? (
            <span role="status" className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">
              ● {connection.provider_label.split(" (")[0]} · {connection.models.length} models
            </span>
          ) : (
            <span role="status" className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">
              ○{" "}
              {loadError ? "AI Service unavailable" : connection ? "AI Service failed" : "AI Service disconnected"} ·{" "}
              <Link href={aiServiceHref} className="underline">
                Connect
              </Link>
            </span>
          )}
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
        <div className="flex gap-1">
          <dt className="font-medium text-slate-700">Tokens (last 24 h):</dt>
          <dd>{usage ? usage.total_tokens.toLocaleString() : "—"}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="font-medium text-slate-700">In / Out:</dt>
          <dd>{usage ? `${usage.input_tokens.toLocaleString()} / ${usage.output_tokens.toLocaleString()}` : "—"}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="font-medium text-slate-700">Requests:</dt>
          <dd>{usage ? usage.requests.toLocaleString() : "—"}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="font-medium text-slate-700">Last used:</dt>
          <dd>{usage?.last_used_at ? new Date(usage.last_used_at).toLocaleString() : "Never"}</dd>
        </div>
        {usage && usage.by_model.length > 0 && (
          <div className="flex gap-1">
            <dt className="font-medium text-slate-700">By model:</dt>
            <dd>{usage.by_model.map((m) => `${m.model} ${m.total_tokens.toLocaleString()}`).join(" · ")}</dd>
          </div>
        )}
      </dl>
      <section aria-labelledby={`methodology-${methodology.id}`} className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-2 border-b border-slate-200 pb-1">
          <h2 id={`methodology-${methodology.id}`} className="text-sm font-semibold text-slate-900">
            {methodology.name}
          </h2>
          <p className="text-xs text-slate-500">
            {methodology.description} <span className="font-medium text-slate-700">Best for:</span>{" "}
            {methodology.bestFor}
          </p>
        </div>
        {topicError && (
          <p role="alert" className="text-xs text-red-700">
            {topicError}
          </p>
        )}
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2">
          {methodology.phases.map((phase, index) => (
            <PhaseBox
              key={phase.name}
              phase={phase}
              index={index}
              models={modelsFor(phase)}
              customTopics={topics.filter((t) => t.phase === phase.name)}
              onAddTopic={handleAddTopic}
              onRemoveTopic={handleRemoveTopic}
            />
          ))}
        </ol>
      </section>
    </section>
  );
}

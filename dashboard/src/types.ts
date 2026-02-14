// Event types received from hooks via Unix socket
export type HookEvent =
  | { type: "session-start"; timestamp: string; projectDir: string }
  | { type: "tool-call"; tool: string; status: "started"; agentId?: string; toolUseId: string }
  | { type: "tool-result"; tool: string; status: "success" | "error"; agentId?: string; toolUseId: string; summary: string }
  | { type: "skill-invoked"; skill: string; timestamp: string }
  | { type: "session-end"; timestamp: string };

// Parsed from JSONL conversation logs
export interface LogMessage {
  uuid: string;
  timestamp: string;
  type: "user" | "assistant" | "progress";
  role?: "user" | "assistant";
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolResult?: string;
  isError?: boolean;
  text?: string;
  tokenUsage?: TokenUsage;
  sessionId?: string;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

// Agent tracking
export type AgentStatus = "active" | "waiting" | "completed";

export interface Agent {
  id: string;
  name: string;
  status: AgentStatus;
  currentAction: string;
  startedAt: number;
  completedAt?: number;
  toolCalls: ToolCall[];
  contextReads: ContextRead[];
  messages: LogMessage[];
  tokenUsage: TokenUsage;
}

export interface ToolCall {
  id: string;
  tool: string;
  status: "pending" | "success" | "error";
  summary: string;
  timestamp: number;
}

export interface ContextRead {
  filePath: string;
  lineRange?: string;
  timestamp: number;
}

// Workflow tracking
export type SkillStage = "brainstorming" | "writing-plans" | "executing-plans" | "finishing-branch";
export type SkillStatus = "inactive" | "active" | "completed";

export interface SkillState {
  stage: SkillStage;
  status: SkillStatus;
  currentStep?: string;
}

export type TaskStatus = "pending" | "in-progress" | "done" | "blocked";
export type ReviewStatus = "none" | "spec-review" | "quality-review" | "approved";

export interface PlanTask {
  number: number;
  name: string;
  status: TaskStatus;
  agent?: string;
  review: ReviewStatus;
}

export interface ActiveSkill {
  name: string;
  startedAt: number;
}

// Top-level dashboard state
export interface DashboardState {
  agents: Agent[];
  selectedAgentId: string | null;
  activePage: "agent-monitor" | "workflow-tracker";
  pipeline: SkillState[];
  activeSkills: ActiveSkill[];
  planTasks: PlanTask[];
  sessionActive: boolean;
  projectDir: string | null;
}

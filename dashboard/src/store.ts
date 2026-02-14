import type {
  Agent,
  ActiveSkill,
  DashboardState,
  HookEvent,
  LogMessage,
  SkillStage,
  SkillState,
  ToolCall,
} from "./types.js";

const SKILL_TO_STAGE: Record<string, SkillStage> = {
  brainstorming: "brainstorming",
  "writing-plans": "writing-plans",
  "executing-plans": "executing-plans",
  "finishing-a-development-branch": "finishing-branch",
  "subagent-driven-development": "executing-plans",
};

function createDefaultPipeline(): SkillState[] {
  return [
    { stage: "brainstorming", status: "inactive" },
    { stage: "writing-plans", status: "inactive" },
    { stage: "executing-plans", status: "inactive" },
    { stage: "finishing-branch", status: "inactive" },
  ];
}

function createDefaultState(): DashboardState {
  return {
    agents: [],
    selectedAgentId: null,
    activePage: "agent-monitor",
    pipeline: createDefaultPipeline(),
    activeSkills: [],
    planTasks: [],
    sessionActive: false,
    projectDir: null,
  };
}

function createAgent(counter: { value: number }, name: string): Agent {
  counter.value += 1;
  return {
    id: `agent-${counter.value}`,
    name,
    status: "active",
    currentAction: "",
    startedAt: Date.now(),
    toolCalls: [],
    contextReads: [],
    messages: [],
    tokenUsage: {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
    },
  };
}

export function createStore() {
  const agentCounter = { value: 0 };
  let state = createDefaultState();
  const listeners: Set<() => void> = new Set();

  function notify() {
    for (const listener of listeners) {
      listener();
    }
  }

  function getOrCreateMainAgent(): Agent {
    let main = state.agents.find((a) => a.name === "Main");
    if (!main) {
      main = createAgent(agentCounter, "Main");
      state.agents = [...state.agents, main];
    }
    return main;
  }

  function handleHookEvent(event: HookEvent) {
    switch (event.type) {
      case "session-start": {
        state = {
          ...state,
          sessionActive: true,
          projectDir: event.projectDir,
        };
        break;
      }
      case "session-end": {
        state = {
          ...state,
          sessionActive: false,
        };
        break;
      }
      case "tool-call": {
        const main = getOrCreateMainAgent();
        const toolCall: ToolCall = {
          id: event.toolUseId,
          tool: event.tool,
          status: "pending",
          summary: "",
          timestamp: Date.now(),
        };
        const updatedMain: Agent = {
          ...main,
          currentAction: event.tool,
          toolCalls: [...main.toolCalls, toolCall],
        };
        state = {
          ...state,
          agents: state.agents.map((a) => (a.id === main.id ? updatedMain : a)),
        };
        break;
      }
      case "tool-result": {
        state = {
          ...state,
          agents: state.agents.map((agent) => ({
            ...agent,
            toolCalls: agent.toolCalls.map((tc) =>
              tc.id === event.toolUseId
                ? { ...tc, status: event.status, summary: event.summary }
                : tc
            ),
          })),
        };
        break;
      }
      case "skill-invoked": {
        const skillName = event.skill.includes(":")
          ? event.skill.split(":")[1]!
          : event.skill;
        const targetStage = SKILL_TO_STAGE[skillName];

        const alreadyTracked = state.activeSkills.some(
          (s) => s.name === skillName,
        );

        const updatedPipeline = targetStage
          ? state.pipeline.map((p) =>
              p.stage === targetStage ? { ...p, status: "active" as const } : p
            )
          : state.pipeline;

        state = {
          ...state,
          pipeline: updatedPipeline,
          activeSkills: alreadyTracked
            ? state.activeSkills
            : [
                ...state.activeSkills,
                { name: skillName, startedAt: Date.now() },
              ],
        };
        break;
      }
    }
    notify();
  }

  function handleLogMessage(msg: LogMessage) {
    if (msg.toolName === "Task" && msg.toolInput) {
      const description = (msg.toolInput.description as string) || "Sub-agent";
      // Ensure main agent exists
      getOrCreateMainAgent();
      const subAgent = createAgent(agentCounter, description);
      state = {
        ...state,
        agents: [...state.agents, subAgent],
      };
    }

    if (msg.toolName === "Skill" && msg.toolInput) {
      const skillFull = msg.toolInput.skill as string;
      // skill format: "superpowers:skill-name" or just "skill-name"
      const skillName = skillFull.includes(":") ? skillFull.split(":")[1]! : skillFull;
      const targetStage = SKILL_TO_STAGE[skillName];

      const updatedPipeline = targetStage
        ? state.pipeline.map((p) =>
            p.stage === targetStage ? { ...p, status: "active" as const } : p
          )
        : state.pipeline;

      const alreadyTracked = state.activeSkills.some(
        (s) => s.name === skillName,
      );

      state = {
        ...state,
        pipeline: updatedPipeline,
        activeSkills: alreadyTracked
          ? state.activeSkills
          : [
              ...state.activeSkills,
              { name: skillName, startedAt: Date.now() } satisfies ActiveSkill,
            ],
      };
    }

    if (msg.toolName === "Read" && msg.toolInput) {
      const main = getOrCreateMainAgent();
      const filePath = (msg.toolInput.file_path as string) || "";
      const updatedMain: Agent = {
        ...main,
        contextReads: [
          ...main.contextReads,
          { filePath, timestamp: Date.now() },
        ],
      };
      state = {
        ...state,
        agents: state.agents.map((a) => (a.id === main.id ? updatedMain : a)),
      };
    }

    notify();
  }

  function setActivePage(page: DashboardState["activePage"]) {
    state = { ...state, activePage: page };
    notify();
  }

  function selectAgent(id: string) {
    state = { ...state, selectedAgentId: id };
    notify();
  }

  function getState(): DashboardState {
    return state;
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    getState,
    subscribe,
    handleHookEvent,
    handleLogMessage,
    setActivePage,
    selectAgent,
  };
}

export type Store = ReturnType<typeof createStore>;

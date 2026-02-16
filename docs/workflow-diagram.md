# Hyperpow Workflow & Process Logic

## Main Development Workflow

The primary flow from idea to merged code. Skills trigger automatically based on context.

```mermaid
flowchart TD
    Start([User message]) --> SkillCheck{Might any<br/>skill apply?}
    SkillCheck -- "yes, any chance" --> InvokeSkill[Invoke Skill tool]
    SkillCheck -- "definitely not" --> Respond([Respond directly])

    InvokeSkill --> Brainstorm

    subgraph Phase1["Phase 1: Brainstorming"]
        Brainstorm[brainstorming skill]
        Brainstorm --> ReadContext[Read project context:<br/>files, docs, commits]
        ReadContext --> AskQuestions[Ask questions one at a time<br/>prefer multiple choice]
        AskQuestions --> ProposeApproaches[Propose 2-3 approaches<br/>with trade-offs]
        ProposeApproaches --> PresentDesign[Present design in<br/>200-300 word sections]
        PresentDesign --> ValidateSection{Section<br/>approved?}
        ValidateSection -- no --> PresentDesign
        ValidateSection -- yes --> MoreSections{More<br/>sections?}
        MoreSections -- yes --> PresentDesign
        MoreSections -- no --> SaveDesign[Save to docs/plans/<br/>YYYY-MM-DD-topic-design.md]
    end

    SaveDesign --> Worktree

    subgraph Phase2["Phase 2: Workspace Isolation"]
        Worktree[using-git-worktrees skill]
        Worktree --> FindDir{Worktree<br/>dir exists?}
        FindDir -- ".worktrees/ or worktrees/" --> VerifyIgnored{Directory<br/>gitignored?}
        FindDir -- "neither" --> CheckCLAUDE{CLAUDE.md<br/>preference?}
        CheckCLAUDE -- yes --> UsePreference[Use specified dir]
        CheckCLAUDE -- no --> AskUser[Ask user:<br/>.worktrees/ or ~/worktrees/]
        VerifyIgnored -- no --> AddGitignore[Add to .gitignore, commit]
        VerifyIgnored -- yes --> CreateWorktree
        AddGitignore --> CreateWorktree
        AskUser --> CreateWorktree
        UsePreference --> CreateWorktree
        CreateWorktree[git worktree add path -b branch]
        CreateWorktree --> ProjectSetup[Auto-detect & run setup:<br/>npm install / cargo build / etc.]
        ProjectSetup --> BaselineTests{Tests<br/>pass?}
        BaselineTests -- yes --> WorktreeReady([Worktree ready])
        BaselineTests -- no --> ReportFailures[Report failures,<br/>ask whether to proceed]
    end

    WorktreeReady --> WritePlan

    subgraph Phase3["Phase 3: Planning"]
        WritePlan[writing-plans skill]
        WritePlan --> CreatePlan[Break into bite-sized tasks<br/>2-5 min each, TDD steps]
        CreatePlan --> SavePlan[Save to docs/plans/<br/>YYYY-MM-DD-feature.md]
        SavePlan --> ExecChoice{Execution<br/>method?}
    end

    ExecChoice -- "Same session" --> SDD
    ExecChoice -- "Parallel session" --> EP

    subgraph Phase4a["Phase 4a: Subagent-Driven Development"]
        SDD[subagent-driven-development skill]
        SDD --> ExtractTasks[Read plan, extract all tasks<br/>with full text]
        ExtractTasks --> DispatchImpl[Dispatch implementer<br/>subagent with task + context]
        DispatchImpl --> ImplQuestions{Subagent<br/>has questions?}
        ImplQuestions -- yes --> AnswerQ[Answer questions,<br/>provide context]
        AnswerQ --> DispatchImpl
        ImplQuestions -- no --> ImplWork[Subagent implements,<br/>tests, commits, self-reviews]
        ImplWork --> SpecReview[Dispatch spec reviewer<br/>subagent]
        SpecReview --> SpecPass{Spec<br/>compliant?}
        SpecPass -- no --> FixSpec[Implementer fixes<br/>spec gaps]
        FixSpec --> SpecReview
        SpecPass -- yes --> QualityReview[Dispatch code quality<br/>reviewer subagent]
        QualityReview --> QualityPass{Quality<br/>approved?}
        QualityPass -- no --> FixQuality[Implementer fixes<br/>quality issues]
        FixQuality --> QualityReview
        QualityPass -- yes --> MarkComplete[Mark task complete]
        MarkComplete --> MoreTasks{More<br/>tasks?}
        MoreTasks -- yes --> DispatchImpl
        MoreTasks -- no --> FinalReview[Dispatch final code-reviewer<br/>for entire implementation]
    end

    subgraph Phase4b["Phase 4b: Executing Plans (Parallel Session)"]
        EP[executing-plans skill]
        EP --> LoadPlan[Load plan, review critically]
        LoadPlan --> Concerns{Plan<br/>concerns?}
        Concerns -- yes --> RaiseConcerns[Raise with user<br/>before starting]
        Concerns -- no --> ExecBatch[Execute batch<br/>default: first 3 tasks]
        RaiseConcerns --> ExecBatch
        ExecBatch --> BatchReport[Report: what was implemented,<br/>verification output]
        BatchReport --> Feedback[Wait for user feedback]
        Feedback --> ApplyChanges[Apply changes if needed]
        ApplyChanges --> MoreBatches{More<br/>tasks?}
        MoreBatches -- yes --> ExecBatch
        MoreBatches -- no --> FinalReview4b[Final verification]
    end

    FinalReview --> Finish
    FinalReview4b --> Finish

    subgraph Phase5["Phase 5: Branch Completion"]
        Finish[finishing-a-development-branch skill]
        Finish --> VerifyTests{All tests<br/>pass?}
        VerifyTests -- no --> FixTests[Fix failures first.<br/>Cannot proceed.]
        VerifyTests -- yes --> PresentOptions

        PresentOptions[Present 4 options]
        Opt1[1. Merge locally]
        Opt2[2. Push & create PR]
        Opt3[3. Keep branch as-is]
        Opt4[4. Discard work]

        PresentOptions --> Opt1
        PresentOptions --> Opt2
        PresentOptions --> Opt3
        PresentOptions --> Opt4

        Opt1 --> Cleanup[Clean up worktree]
        Opt2 --> Cleanup
        Opt4 --> ConfirmDiscard[Require typed<br/>'discard' confirmation] --> Cleanup
        Opt3 --> KeepWorktree([Keep worktree])
        Cleanup --> Done([Done])
    end
```

## TDD Cycle (Within Each Implementation Task)

Every task follows strict RED-GREEN-REFACTOR. No production code without a failing test first.

```mermaid
flowchart LR
    RED["RED<br/>Write failing test"]
    VerifyRed{Fails<br/>correctly?}
    GREEN["GREEN<br/>Minimal code to pass"]
    VerifyGreen{All tests<br/>pass?}
    REFACTOR["REFACTOR<br/>Clean up"]
    Next([Next test])

    RED --> VerifyRed
    VerifyRed -- "wrong failure" --> RED
    VerifyRed -- yes --> GREEN
    GREEN --> VerifyGreen
    VerifyGreen -- no --> GREEN
    VerifyGreen -- yes --> REFACTOR
    REFACTOR --> VerifyGreen
    VerifyGreen -- yes --> Next
    Next --> RED

    style RED fill:#ffcccc
    style GREEN fill:#ccffcc
    style REFACTOR fill:#ccccff
```

**Iron law:** Code written before its test? Delete it. Start over.

## Systematic Debugging

Triggered when encountering any bug, test failure, or unexpected behavior.

```mermaid
flowchart TD
    Bug([Bug / test failure / unexpected behavior]) --> Phase1

    subgraph Phase1D["Phase 1: Root Cause Investigation"]
        Phase1[Read error messages carefully]
        Phase1 --> Reproduce[Reproduce consistently]
        Reproduce --> RecentChanges[Check recent changes:<br/>git diff, commits, config]
        RecentChanges --> MultiComp{Multi-component<br/>system?}
        MultiComp -- yes --> Instrument[Add diagnostic logging<br/>at each component boundary]
        MultiComp -- no --> Trace[Trace data flow<br/>to find bad value source]
        Instrument --> Trace
    end

    Trace --> Phase2D

    subgraph Phase2D["Phase 2: Pattern Analysis"]
        Phase2D[Find working examples<br/>in codebase]
        Phase2D --> Compare[Compare working vs broken:<br/>list every difference]
        Compare --> Dependencies[Understand dependencies,<br/>config, assumptions]
    end

    Dependencies --> Phase3D

    subgraph Phase3D["Phase 3: Hypothesis & Testing"]
        Phase3D[Form single hypothesis:<br/>'X is root cause because Y']
        Phase3D --> MinimalTest[Test with smallest<br/>possible change]
        MinimalTest --> Worked{Fixed?}
        Worked -- no --> CountFixes{Tried<br/>3+ fixes?}
        CountFixes -- no --> Phase3D
        CountFixes -- yes --> QuestionArch[STOP: Question architecture.<br/>Discuss with user.]
        Worked -- yes --> Phase4D
    end

    subgraph Phase4D["Phase 4: Implementation"]
        Phase4D[Create failing test case<br/>using TDD skill]
        Phase4D --> SingleFix[Implement single fix<br/>at root cause]
        SingleFix --> Verify[Verify: test passes,<br/>no regressions]
    end

    Verify --> Verified([Bug resolved])
```

## Code Review Flow

Two review paths depending on source.

```mermaid
flowchart TD
    subgraph Requesting["Requesting Code Review"]
        GetSHAs[Get BASE_SHA and HEAD_SHA]
        GetSHAs --> Dispatch[Dispatch code-reviewer subagent<br/>with: what, plan, SHAs]
        Dispatch --> ReceiveFeedback[Receive categorized feedback:<br/>Critical / Important / Minor]
    end

    subgraph Acting["Acting on Feedback"]
        ReceiveFeedback --> ReadAll[Read complete feedback<br/>without reacting]
        ReadAll --> Understand[Restate requirement<br/>in own words]
        Understand --> VerifyCB[Verify against<br/>codebase reality]
        VerifyCB --> Evaluate{Technically<br/>sound?}
        Evaluate -- "wrong" --> PushBack[Push back with<br/>technical reasoning]
        Evaluate -- "unclear" --> Clarify[Ask for clarification<br/>before implementing anything]
        Evaluate -- "correct" --> Implement
        Implement[Implement one item at a time,<br/>test each fix individually]
        Implement --> NoRegression{Regressions?}
        NoRegression -- no --> NextItem{More items?}
        NoRegression -- yes --> FixRegression[Fix regression]
        FixRegression --> NoRegression
        NextItem -- yes --> Implement
        NextItem -- no --> ReviewDone([Review complete])
    end
```

## Parallel Agent Dispatch

For 2+ independent problems that don't share state.

```mermaid
flowchart TD
    MultipleFailures{Multiple<br/>failures?} -- yes --> Independent{Are they<br/>independent?}
    Independent -- "no, related" --> SingleAgent[Single agent<br/>investigates all]
    Independent -- yes --> CanParallel{Can work<br/>in parallel?}
    CanParallel -- "no, shared state" --> SequentialAgents[Sequential agents]
    CanParallel -- yes --> Identify

    Identify[Identify independent<br/>problem domains]
    Identify --> Scope[Create focused task per domain:<br/>specific scope, clear goal,<br/>constraints, expected output]
    Scope --> DispatchAll[Dispatch all agents<br/>in parallel]
    DispatchAll --> Agent1[Agent 1:<br/>Domain A]
    DispatchAll --> Agent2[Agent 2:<br/>Domain B]
    DispatchAll --> Agent3[Agent 3:<br/>Domain C]
    Agent1 --> Integrate
    Agent2 --> Integrate
    Agent3 --> Integrate
    Integrate[Review summaries,<br/>check for conflicts,<br/>run full test suite]
    Integrate --> AllGreen{All tests<br/>pass?}
    AllGreen -- yes --> Done([Complete])
    AllGreen -- no --> Debug[Debug conflicts]
```

## Dashboard Data Flow

How the terminal dashboard receives and displays session data.

```mermaid
flowchart LR
    subgraph Hooks["Claude Code Hooks (bash)"]
        SessionStart[session-start.sh]
        PreTool[pre-tool-use.sh]
        PostTool[post-tool-use.sh]
        Stop[stop.sh]
    end

    subgraph Socket["Unix Socket"]
        Sock[/tmp/hyperpow-dash.sock]
    end

    subgraph Logs["JSONL Conversation Logs"]
        LogFile[~/.claude/projects/*/conversation.jsonl]
    end

    subgraph Dashboard["Dashboard (Ink/React)"]
        Server[server.ts<br/>createEventServer]
        Parser[log-parser.ts<br/>parseLogLine]
        Store[store.ts<br/>createStore]
        App[app.tsx]
        AgentMon[Agent Monitor page]
        WorkflowTrack[Workflow Tracker page]
    end

    SessionStart -- "nc -U" --> Sock
    PreTool -- "nc -U" --> Sock
    PostTool -- "nc -U" --> Sock
    Stop -- "nc -U" --> Sock

    Sock --> Server
    Server -- HookEvent --> Store

    LogFile -- "chokidar watch" --> Parser
    Parser -- LogMessage --> Store

    Store -- state --> App
    App --> AgentMon
    App --> WorkflowTrack
```

## Skill Dependency Map

How skills reference and require each other.

```mermaid
flowchart TD
    UH[using-hyperpow<br/><i>meta: skill discovery</i>]

    BS[brainstorming]
    WT[using-git-worktrees]
    WP[writing-plans]
    SDD[subagent-driven-development]
    EP[executing-plans]
    TDD[test-driven-development]
    SD[systematic-debugging]
    VBC[verification-before-completion]
    RCR[requesting-code-review]
    RecCR[receiving-code-review]
    DPA[dispatching-parallel-agents]
    FAB[finishing-a-development-branch]

    BS -- "after design approved" --> WT
    BS -- "then" --> WP

    WT -- "pairs with" --> FAB

    WP -- "same session" --> SDD
    WP -- "parallel session" --> EP

    SDD -- "per task" --> TDD
    SDD -- "after each task" --> RCR
    SDD -- "after all tasks" --> FAB

    EP -- "per task" --> TDD
    EP -- "after batch" --> RCR
    EP -- "after all tasks" --> FAB

    RCR -- "when receiving feedback" --> RecCR

    SD -- "Phase 4: create test" --> TDD
    SD -- "after fix" --> VBC

    TDD -- "verify before claiming done" --> VBC

    DPA -. "independent tasks" .-> SDD

    style UH fill:#ffffcc
    style BS fill:#e6f3ff
    style WT fill:#e6f3ff
    style WP fill:#e6f3ff
    style SDD fill:#ffe6e6
    style EP fill:#ffe6e6
    style TDD fill:#e6ffe6
    style SD fill:#f0e6ff
    style VBC fill:#e6ffe6
    style RCR fill:#fff0e6
    style RecCR fill:#fff0e6
    style DPA fill:#ffe6e6
    style FAB fill:#e6f3ff
```

**Legend:**
- Blue: Collaboration/workflow skills
- Red: Execution skills
- Green: Quality assurance skills
- Purple: Debugging skills
- Orange: Review skills
- Yellow: Meta skill

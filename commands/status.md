---
description: Show current session status including workflow pipeline, active skills, and session stats
---

Read the file `/tmp/hyperpow-state.json`. If it does not exist, respond with:

"No active session. Start working to see status."

If it exists, parse the JSON and display the session status in this exact format:

```
Workflow Pipeline:  brainstorming [status] → writing-plans [status] → executing-plans [status] → finishing [status]
Active Skills:      [list of skill names with relative time since invocation]
Session Stats:      [toolCallCount] tool calls, [agentCount] agents
```

For the pipeline, mark stages based on the `pipelineStage` field:
- Stages before the current stage: show ✔ after the name
- The current active stage: show ◀ after the name
- Stages after the current stage: show as-is (no marker)
- If pipelineStage is empty, show all stages unmarked

For active skills, list each skill from the `skills` array with its name and how long ago it was invoked (e.g., "2m ago", "1h ago") calculated from the `invokedAt` timestamp.

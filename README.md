# n8n-nodes-rush

This is an n8n community node. It lets you use [Rush](https://getrush.ai) in your n8n workflows.

Rush is the platform companies build and run their own agents on. Each session gets its own cloud computer, runs an agent (Claude Code, Codex, OpenCode, or one of your saved agents) and comes back with an answer, files or a pull request, along with what it cost.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

- [Installation](#installation)
- [Operations](#operations)
- [Credentials](#credentials)
- [Usage](#usage)
- [Example workflow](#example-workflow)
- [Compatibility](#compatibility)
- [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation and install `n8n-nodes-rush`.

## Operations

### Rush node, Session resource

| Operation | What it does | Rush API call |
| --- | --- | --- |
| Run and Wait | Starts a session, checks it every 10 seconds, and returns it once it finishes or 'Max Wait' passes | `POST /o/{org}/sessions`, then `GET /o/{org}/sessions/{id}` |
| Start | Starts a session and returns at once with its ID and status | `POST /o/{org}/sessions` |
| Get | Reads a session: its status, the agent's answer (`result`), recap, pull request, files and cost | `GET /o/{org}/sessions/{id}` |
| Get Many | Lists your organization's sessions, newest first, with an optional status filter (at most 100) | `GET /o/{org}/sessions` |
| Send Message | Sends a follow-up to a session, which continues on the same computer | `POST /o/{org}/sessions/{id}/messages` |
| Cancel | Stops a running session and releases its computer. A finished session keeps its answer | `POST /o/{org}/sessions/{id}/cancel` |

'Agent' takes a choice from the list (Claude Code, Codex, OpenCode and your saved agents) or a harness name, saved agent name or saved agent ID typed in. Under 'Additional Fields' you can set a 'Model', a 'Computer Size' and a 'Request ID'. Send the same 'Request ID' (a UUID) on a retry and Rush returns the session it already started instead of starting and billing a second one.

A session stops when its status is `completed`, `needs_review` (finished without the proof it was asked for), `failed`, `cancelled` or `expired`, or when it waits: parked between turns (`paused`) or on a person (`input_required`). If 'Max Wait' passes first, 'Run and Wait' returns the session as it stands, still `running`, so read it later with 'Get'.

With 'Simplify' on (the default), a session comes back as `execution_id`, `status`, `result`, `recap_headline`, `pr_url`, `total_cost_usd`, `error_code`, `error_message`, `created_at` and `completed_at`. Turn it off for the full session.

### Rush Trigger node

Checks your organization's sessions on the schedule you set and starts the workflow once for each finished turn that ends with one of the chosen statuses ('Completed', 'Needs Review', 'Failed'). A session that gets a follow-up fires again when that turn finishes. The first time the workflow is activated it starts from the newest finished session, so old sessions are not replayed. It remembers the last finish it saw, so after the workflow was off it delivers what finished meanwhile. Each check reads the 100 newest sessions per status, so more than 100 finishes of one status between two checks would drop the oldest of them.

## Credentials

You need a Rush account and an API key.

1. Sign in at [cloud.getrush.ai](https://cloud.getrush.ai).
2. Open **Developers** and create an API key. Copy it; it starts with `rk_live_` and is shown once.
3. Note your organization: the part after `/o/` in the example requests on the Developers page.
4. In n8n, create a **Rush API** credential with the 'API Key' and the 'Organization'.

n8n checks the credential by listing your saved agents (`GET /o/{org}/agents`). A key acts as the member who created it, in its own organization only. Sessions started with a key run on Rush's models and are paid from that member's prepaid Rush credits.

## Usage

- **Hand a task to an agent and use its answer**: 'Run and Wait' with 'Agent' set to Claude Code and a 'Task' such as "Summarize yesterday's failed CI runs in acme/web". The answer is in `result`.
- **Long work**: 'Start' returns at once. Read the session later with 'Get', or let a separate workflow start from the 'Rush Trigger' node when it finishes.
- **Code changes**: name the repository and ask for a pull request in the 'Task'. The pull request's URL comes back in `pr_url`. Install the Rush GitHub App on the repository first, in **Settings → Connections** in the console.
- **Follow-ups**: 'Send Message' continues a session with its computer and context. The answer is the session's `result` once that turn finishes; a message sent while a turn is running waits in line, and until it runs 'Get' still shows the previous answer.
- **AI agents in n8n**: the Rush node can be used as a tool by n8n's AI Agent node.

A session costs money: compute by the second plus model tokens, read back in `total_cost_usd`. 'Get', 'Get Many', 'Cancel' and the trigger cost nothing.

## Example workflow

A manual trigger that hands Claude Code a task and waits for the answer. Copy it and paste it onto the n8n canvas, then choose your Rush credential on the Rush node.

```json
{
  "nodes": [
    {
      "parameters": {},
      "name": "When clicking 'Execute workflow'",
      "type": "n8n-nodes-base.manualTrigger",
      "typeVersion": 1,
      "position": [0, 0]
    },
    {
      "parameters": {
        "resource": "session",
        "operation": "runAndWait",
        "agent": { "__rl": true, "mode": "list", "value": "claude" },
        "input": "List three things to check before publishing an npm package, one line each.",
        "maxWait": 600,
        "simplify": true
      },
      "name": "Rush",
      "type": "n8n-nodes-rush.rush",
      "typeVersion": 1,
      "position": [220, 0]
    }
  ],
  "connections": {
    "When clicking 'Execute workflow'": {
      "main": [[{ "node": "Rush", "type": "main", "index": 0 }]]
    }
  }
}
```

## Compatibility

Built with `@n8n/node-cli` 1.5 and tested on n8n 2.50.8. The nodes have no runtime dependencies.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Rush](https://getrush.ai)
- [Rush developer API documentation](https://getrush.ai/docs/)

## License

[MIT](LICENSE)

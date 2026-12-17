# n8n-nodes-forest

An n8n community node that lists and counts Forest records and related records, and runs custom actions, through the Forest Gateway API.

## Installation

### In n8n Desktop or Self-hosted

1. Go to **Settings > Community Nodes**
2. Select **Install**
3. Enter `@forestnpm/n8n-nodes-forest` in the input field
4. Click **Install**

### Manual Installation

```bash
pnpm install @forestnpm/n8n-nodes-forest
```

## Development

### Prerequisites

- Node.js >= 18.10
- pnpm >= 9.1

### Setup

```bash
# Use Node.js 20
nvm use 20

# Install n8n
npm install -g n8n

# Install dependencies
pnpm install

# Build the project
pnpm build

# Run in development mode (watch)
pnpm dev

# Run n8n
n8n
```

### Testing in n8n

1. Build the package: `pnpm build`
2. Link the package globally: `pnpm link --global`
3. In your n8n installation directory: `pnpm link --global @forestnpm/n8n-nodes-forest`
4. Restart n8n

## Credentials

The node calls the [Forest Gateway API](https://docs.forest.app/product/embed/gateway), the REST API your Forest agent serves once the Gateway's `api` service is on (`addGateway({ api: { ... } })`, `@forestadmin/agent` 1.110.1 or later, or the standalone `@forestadmin/gateway` 1.0.2 or later).

The **Forest Gateway API** credential asks for:

- **Gateway API URL**: your agent URL, its Gateway base path if any, then `/api` (e.g. `https://my-agent.example.com/api`).
- **Application Token**: the application token of a Forest service account, which starts with `fgw_`. It is sent in the `X-Forest-Gateway-Key` header.
- **Timezone**: the IANA timezone sent with every request (default `UTC`).

To create an application token, a project admin opens **Project Settings** → **Service accounts**, creates a service account with a role and a team, then selects **Generate application token** and picks the environment of the agent the Gateway API URL points at. Forest shows the secret only once. The workflow gets the permissions of the account's role, and every call is written to the activity logs under the service account.

## Usage

The node has three resources: **Record** (get many, count), **Related Record** (get many, count on a to-many relation) and **Action** (get the form of a custom action, execute it). The Gateway API exposes no create, update or delete: write through a custom action. The node doesn't trigger workflows on Forest events.

For details on filters and aggregations syntax, see the [Forest filters documentation](https://docs.forest.app/reference/agent-api/nodejs#conditiontree-utilities).

## Resources

- [n8n Community Nodes Documentation](https://docs.n8n.io/integrations/community-nodes/)
- [Forest Documentation](https://docs.forest.app/)

## License

MIT

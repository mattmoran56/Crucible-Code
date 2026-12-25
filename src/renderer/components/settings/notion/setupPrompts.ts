/** Prompts for an agent with the Notion MCP: it sets up the database and writes our config file. */

export function buildCreatePrompt(projectId: string, configPath: string): string {
  return `You have access to the Notion MCP and filesystem tools. Help me set up
Crucible-Code's Notion task integration for project id "${projectId}".

1. Using the Notion MCP, create a new database called "Crucible Tasks" with:
     - Task (title)
     - Status (status, with options: Ready, In Progress, Done)
     - Crucible Branch (URL)
   Tell me the new database's id.

2. Ask me for my Notion internal-integration token (do not guess).

3. Open the JSON file at:
       ${configPath}
   Read it, then set the entry configByProject["${projectId}"] to:
   {
     "enabled": true,
     "apiToken": "<the token from step 2>",
     "databaseId": "<the id from step 1>",
     "filters": [{ "property": "Status", "type": "status", "operator": "equals", "value": "Ready" }],
     "pickupUpdates": [
       { "property": "Status", "type": "status", "value": "In Progress" },
       { "property": "Crucible Branch", "type": "url", "value": "https://github.com/<owner>/<repo>/tree/{{branch}}" }
     ],
     "startupPromptTemplate": "/notion-ticket {{taskUrl}}",
     "branchNameTemplate": "notion/{{taskTitleSlug}}",
     "titlePropertyName": "Task"
   }
   Preserve every other key in configByProject. Write the file back.

4. Confirm the file was written. Crucible will pick up the new config within 5 seconds automatically — no restart needed.`
}

export function buildExistingPrompt(projectId: string, configPath: string): string {
  return `You have access to the Notion MCP and filesystem tools. Help me wire
Crucible-Code's Notion task integration to my existing Notion database
called "<DB NAME>" for project id "${projectId}".

1. Using the Notion MCP, search for a database whose title matches "<DB NAME>"
   and return its id. If there are multiple matches, list them and ask me
   which one before continuing.

2. Fetch the schema of that database (property names + types + status/select
   options). Show me the schema, then propose:
     - which property to use as the "trigger" (the value of Status, or whatever
       I'm using to mark a task as ready to pick up),
     - which property to flip on pickup, and to what value,
     - which property (if any) to write the Crucible branch URL into.
   Wait for my confirmation before continuing.

3. Ask me for my Notion internal-integration token (do not guess).

4. Open the JSON file at:
       ${configPath}
   Read it, then set the entry configByProject["${projectId}"] to a NotionIntegrationConfig built from the choices in step 2. Use this shape (fill in the values from the schema you fetched):
   {
     "enabled": true,
     "apiToken": "<the token from step 3>",
     "databaseId": "<the id from step 1>",
     "filters": [/* property + type + operator + value from step 2 */],
     "pickupUpdates": [/* one or more {property, type, value}, including
                          "{{branch}}" if I asked for the branch URL */],
     "startupPromptTemplate": "/notion-ticket {{taskUrl}}",
     "branchNameTemplate": "notion/{{taskTitleSlug}}",
     "titlePropertyName": "<the title-type property from the fetched schema>"
   }
   Preserve every other key in configByProject. Write the file back.

5. Confirm the file was written. Crucible will pick up the new config within 5 seconds automatically — no restart needed.`
}

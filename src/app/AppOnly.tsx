import type { ToolDef } from "../tools/types";
import { Badge, Button, EmptyState } from "../lib/ui";
import { openExternal } from "../lib/openExternal";

export const MAC_APP_URL = "https://github.com/vuhpquang/devkit/releases/latest";

export function MacAppBadge() {
  return <Badge>Mac app</Badge>;
}

/** Web version, a tool that needs the Mac app: why, and where to get it. */
export function AppOnly({ tool }: { tool: ToolDef }) {
  return (
    <EmptyState icon={tool.icon} title={`${tool.name} needs the Mac app`}>
      <p>
        {tool.id === "gitlab"
          ? "It signs in to your own GitLab server, which a web page can't reach."
          : "It works with macOS itself, which a web page can't do."}
      </p>
      <Button variant="primary" className="mt-4" onClick={() => openExternal(MAC_APP_URL)}>
        Get DevKit for Mac
      </Button>
    </EmptyState>
  );
}

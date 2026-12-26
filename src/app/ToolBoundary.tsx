import { Component, Suspense, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button, EmptyState, Spinner } from "../lib/ui";

/** Web version: a tool's code loads when it opens. Shows a spinner meanwhile, and a way out when it can't be loaded. */
export class ToolBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <EmptyState icon={RefreshCw} title="This tool didn't load">
          <p>Check your connection, then reload. Your input is kept.</p>
          <Button className="mt-4" onClick={() => location.reload()}>
            Reload
          </Button>
        </EmptyState>
      );
    return (
      <Suspense
        fallback={
          <div className="h-full grid place-items-center text-fg-muted">
            <Spinner size={18} />
          </div>
        }
      >
        {this.props.children}
      </Suspense>
    );
  }
}

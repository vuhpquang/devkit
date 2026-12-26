import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";

export type Category =
  | "Playgrounds"
  | "Formatters"
  | "Diff"
  | "Converters"
  | "Encoders"
  | "Generators"
  | "Text"
  | "Design"
  | "System"
  | "Network";

export interface ToolDef {
  id: string;
  name: string;
  category: Category;
  /** One short line shown under the name (header, home grid, palette). */
  description: string;
  icon: LucideIcon;
  keywords: string[];
  component: ComponentType;
  online?: boolean;
  /** Needs the Mac app (system commands, or a private server): the web version lists it but shows how to get the app. */
  appOnly?: boolean;
  /** Works only with macOS itself: hidden in the Windows and Linux apps (see `toolRunsHere`). Implies `appOnly`. */
  macOnly?: boolean;
}

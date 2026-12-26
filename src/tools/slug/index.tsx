import { useMemo } from "react";
import { Link2 } from "lucide-react";
import type { ToolDef } from "../types";
import { Segmented, Toggle, TransformTool, type TransformMode } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { removeDiacritics } from "../../lib/diacritics";
import { slugify } from "./logic";

type Mode = "slug" | "plain";
const SAMPLE = "Cách pha cà phê sữa đá ngon\nĐường Nguyễn Huệ, Quận 1\n";

function Slug() {
  const [separator, setSeparator] = useSaved<"-" | "_" | ".">("separator", "-", { valid: (v) => ["-", "_", "."].includes(v as string) });
  const [lower, setLower] = useSaved("lower", true);
  const modes = useMemo<TransformMode<Mode>[]>(
    () => [
      { value: "slug", label: "Slug", run: (s) => ({ ok: true, value: slugify(s, separator, lower) }), okText: "One slug per line", placeholder: "Tiêu đề bài viết" },
      { value: "plain", label: "Remove diacritics", run: (s) => ({ ok: true, value: removeDiacritics(s) }), okText: "Bỏ dấu", placeholder: "Tiếng Việt có dấu" },
    ],
    [separator, lower],
  );
  return (
    <TransformTool
      modes={modes}
      sample={SAMPLE}
      wrapByDefault
      options={
        <>
          <Segmented<"-" | "_" | ".">
            label="Between words"
            size="sm"
            value={separator}
            onChange={setSeparator}
            options={[
              { value: "-", label: "a-b" },
              { value: "_", label: "a_b" },
              { value: ".", label: "a.b" },
            ]}
          />
          <Toggle on={lower} onToggle={() => setLower((v) => !v)}>
            Lowercase
          </Toggle>
        </>
      }
    />
  );
}

export const tool: ToolDef = {
  id: "slug",
  name: "Slug & Diacritics",
  category: "Text",
  description: "Make URL slugs, or remove Vietnamese diacritics from text",
  icon: Link2,
  keywords: ["slug", "diacritics", "accents", "vietnamese", "bỏ dấu", "bo dau", "tiếng việt", "url", "permalink"],
  component: Slug,
};

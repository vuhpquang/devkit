import { useDeferredValue, useMemo, useRef, useState } from "react";
import { File, Fingerprint, FolderOpen, X } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, Button, EditorPane, KeyValueList, Notice, Panel, Segmented, Spinner, TextInput, ToolBar, ToolPage, cx } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { formatBytes } from "../../lib/image";
import { openFile, useFileDrop, type OpenedFile } from "../../lib/files";
import { NAMES, hashAll, hashBytes, hmacAll, matching, type Digests } from "./logic";

function Hash() {
  const [input, setInput] = useSaved("input", "");
  const [upper, setUpper] = useSaved<"lower" | "upper">("case", "lower", { valid: (v) => v === "lower" || v === "upper" });
  // The key is a secret and is never stored.
  const [key, setKey] = useState("");
  const [expected, setExpected] = useState("");
  const [file, setFile] = useState<{ name: string; size: number; digests: Digests | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef(0);
  const deferred = useDeferredValue(input);
  const text = useMemo(() => (key ? hmacAll(deferred, key) : hashAll(deferred)), [deferred, key]);
  const digests = file ? file.digests : text;
  const fmt = (s: string) => (upper === "upper" ? s.toUpperCase() : s);
  const match = digests && matching(digests, expected);

  const load = (f: OpenedFile) => {
    const id = ++run.current;
    setError(null);
    setFile({ name: f.name, size: f.bytes.length, digests: null });
    hashBytes(f.bytes, () => id !== run.current).then(
      (d) => d && id === run.current && setFile({ name: f.name, size: f.bytes.length, digests: d }),
      (e) => (setFile(null), setError((e as Error).message)),
    );
  };
  const { dragging, dropProps } = useFileDrop(load, setError);

  return (
    <ToolPage>
      <ToolBar>
        <Segmented
          label="Letter case"
          size="sm"
          value={upper}
          onChange={setUpper}
          options={[
            { value: "lower", label: "abc" },
            { value: "upper", label: "ABC" },
          ]}
        />
        <Button icon={FolderOpen} onClick={() => void openFile("Any file").then((f) => f && load(f), (e) => setError((e as Error).message))}>
          File…
        </Button>
        {!file && <TextInput mono aria-label="HMAC key" value={key} onChange={(e) => setKey(e.target.value)} placeholder="HMAC key (optional)" className="w-48" />}
        <TextInput mono aria-label="Expected checksum" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Paste a checksum to compare" className="flex-1 min-w-48" />
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 flex flex-col rounded-lg", dragging && "ring-2 ring-accent")}>
        {file ? (
          <Panel
            title="File"
            icon={File}
            className="flex-1"
            actions={<Button size="sm" variant="ghost" icon={X} label="Close the file" onClick={() => (run.current++, setFile(null))} />}
          >
            <div className="p-4">
              <p className="font-medium break-all">{file.name}</p>
              <p className="text-sm text-fg-muted">{formatBytes(file.size)}</p>
            </div>
          </Panel>
        ) : (
          <EditorPane title="Input" value={input} onChange={setInput} placeholder="Text to hash, or drop a file here" wrap autoFocus className="flex-1" />
        )}
      </div>
      <Panel
        title={key && !file ? "HMAC" : "Digests"}
        icon={Fingerprint}
        className="shrink-0"
        meta={file || input ? undefined : "of an empty string"}
        actions={match === null || !digests ? undefined : match ? <Badge tone="success">{NAMES[match]} matches</Badge> : <Badge tone="danger">No match</Badge>}
      >
        {digests ? (
          <KeyValueList copy mono labelWidth="5rem" rows={(Object.keys(NAMES) as (keyof Digests)[]).map((k) => ({ label: NAMES[k], value: fmt(digests[k]) }))} />
        ) : (
          <div className="p-4 flex items-center gap-2 text-fg-muted">
            <Spinner /> Reading the file…
          </div>
        )}
      </Panel>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "hash",
  name: "Hash Generator",
  category: "Generators",
  description: "MD5, SHA and HMAC digests of text or a file",
  icon: Fingerprint,
  keywords: ["hash", "md5", "sha", "sha256", "sha512", "hmac", "checksum", "digest", "file", "verify"],
  component: Hash,
};

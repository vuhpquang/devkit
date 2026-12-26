import { Binary, FileText, FolderOpen } from "lucide-react";
import { useState } from "react";
import type { ToolDef } from "../types";
import { Button, EditorPane, Notice, Segmented, Select, Split, ToolBar, ToolPage, cx, type Status } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { openFile, useFileDrop, type OpenedFile } from "../../lib/files";
import { decodeFields, printFields, readBytes, toHex, unframe } from "./logic";

type Mode = "raw" | "schema";
const SAMPLE = "08 2a 12 03 4c 61 6e 1a 0f 0a 0b c4 90 c3 a0 20 4e e1 ba b5 6e 67 10 01 21 00 00 00 00 00 80 33 40";
const SAMPLE_PROTO = `syntax = "proto3";

message Customer {
  int32 id = 1;
  string name = 2;
  Address address = 3;
  double balance = 4;
}
message Address {
  string city = 1;
  bool home = 2;
}
`;
const MAX = 200_000;

function Protobuf() {
  const handoff = useHandoffText();
  const [mode, setMode] = useSaved<Mode>("mode", "raw", { valid: (v) => v === "raw" || v === "schema" });
  const [input, setInput] = useSaved("input", "", { prefer: handoff?.text });
  const [proto, setProto] = useSaved("proto", "");
  const [type, setType] = useSaved("type", "");
  const [error, setError] = useState<string | null>(null);

  const types = useAsync(() => (mode === "schema" && proto.trim() ? import("../../lib/heavy/protobuf.heavy").then((m) => m.messageTypes(proto)) : null), [mode, proto]);
  const chosen = types.value?.includes(type) ? type : (types.value?.[0] ?? "");
  const decode = async () => {
    const { bytes, framed } = unframe(readBytes(input));
    const text = mode === "raw" ? printFields(decodeFields(bytes)) : (await import("../../lib/heavy/protobuf.heavy")).decodeWith(proto, chosen, bytes);
    return { text, note: `${bytes.length.toLocaleString()} bytes${framed ? ", gRPC frame removed" : ""}` };
  };
  const r = useAsync(() => (input.trim() && (mode === "raw" || chosen) ? decode() : null), [mode, input, proto, chosen]);

  const load = (f: OpenedFile) => {
    if (f.name.endsWith(".proto")) {
      setProto(new TextDecoder().decode(f.bytes));
      setMode("schema");
    } else if (f.bytes.length > MAX) return setError("This file is larger than 200 KB.");
    else setInput(toHex(f.bytes));
    setError(null);
  };
  const { dragging, dropProps } = useFileDrop(load, setError);
  const problem = types.error ?? r.error;
  const status: Status = problem ? { kind: "error", text: problem } : r.value ? { kind: "ok", text: r.value.note } : { kind: "idle", text: mode === "schema" && !proto.trim() ? "Paste the .proto file" : "Paste a message as hex or Base64" };

  return (
    <ToolPage>
      <ToolBar
        end={
          <>
            <Button size="sm" variant="ghost" icon={FileText} onClick={() => (setInput(SAMPLE), setProto(SAMPLE_PROTO))}>
              Sample
            </Button>
            <Button size="sm" variant="ghost" icon={FolderOpen} onClick={() => void openFile("Protobuf").then((f) => f && load(f), (e) => setError((e as Error).message))}>
              Open…
            </Button>
          </>
        }
      >
        <Segmented<Mode>
          label="How to read it"
          value={mode}
          onChange={setMode}
          options={[
            { value: "raw", label: "Without schema" },
            { value: "schema", label: "With .proto" },
          ]}
        />
        {mode === "schema" && !!types.value?.length && (
          <Select aria-label="Message type" value={chosen} onChange={(e) => setType(e.target.value)}>
            {types.value.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        )}
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 flex rounded-lg", dragging && "ring-2 ring-accent")}>
        <Split className={mode === "schema" ? "min-[720px]:grid-rows-2" : undefined}>
          <EditorPane title="Message" value={input} onChange={setInput} wrap placeholder="08 96 01 or CJYB" autoFocus />
          <EditorPane title="Decoded" value={problem ? "" : (r.value?.text ?? "")} readOnly lang={mode === "raw" ? "protobuf" : "json"} status={status} className={mode === "schema" ? "min-[720px]:row-span-2" : undefined} />
          {mode === "schema" && <EditorPane title=".proto" value={proto} onChange={setProto} lang="protobuf" placeholder={'syntax = "proto3";'} />}
        </Split>
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "protobuf",
  name: "Protobuf Decoder",
  category: "Encoders",
  description: "Read protobuf and gRPC messages, with or without the .proto file",
  icon: Binary,
  keywords: ["protobuf", "proto", "grpc", "decode", "binary", "hex", "wire"],
  component: Protobuf,
};

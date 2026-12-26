import { useState } from "react";
import { FileText, FolderOpen, ScrollText } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, Button, EditorPane, EmptyState, KeyValueList, Notice, Panel, Split, ToolBar, ToolPage, cx } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { decodeText, openFile, useFileDrop, type OpenedFile } from "../../lib/files";
import type { CertInfo } from "../../lib/heavy/x509.heavy";
import { SAMPLE, commonName, validity } from "./logic";

const EXTS = ["pem", "crt", "cer", "der", "csr", "txt"];
const toPem = (b: Uint8Array) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return `-----BEGIN CERTIFICATE-----\n${btoa(s).match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----\n`;
};
const date = (n: number) => new Date(n).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Certificate({ c, now }: { c: CertInfo; now: number }) {
  const v = c.kind === "certificate" ? validity(c.from, c.to, now) : null;
  return (
    <Panel
      title={c.kind === "request" ? "Signing request" : c.selfSigned ? "Self-signed" : c.ca ? "Authority" : "Certificate"}
      icon={ScrollText}
      meta={commonName(c.subject)}
      actions={v && <Badge tone={v.tone}>{v.text}</Badge>}
      className="shrink-0"
    >
      <KeyValueList
        copy
        rows={[
          { label: "Subject", value: c.subject },
          ...(c.names.length ? [{ label: "Valid for", value: c.names.join(", "), mono: true }] : []),
          ...(c.kind === "certificate"
            ? [
                { label: "Issuer", value: c.issuer },
                { label: "From", value: date(c.from), copyText: new Date(c.from).toISOString() },
                { label: "Until", value: date(c.to), copyText: new Date(c.to).toISOString() },
              ]
            : []),
          { label: "Key", value: c.key },
          { label: "Signature", value: c.signature },
          ...(c.usages.length ? [{ label: "Used for", value: c.usages.join(", ") }] : []),
          ...(c.serial ? [{ label: "Serial", value: c.serial, mono: true }] : []),
          { label: "SHA-256", value: c.sha256, mono: true },
          { label: "SHA-1", value: c.sha1, mono: true },
          ...(c.ski ? [{ label: "Subject key id", value: c.ski, mono: true }] : []),
          ...(c.aki ? [{ label: "Issuer key id", value: c.aki, mono: true }] : []),
        ]}
      />
    </Panel>
  );
}

function X509() {
  const handoff = useHandoffText();
  const [input, setInput] = useSaved("input", "", { prefer: handoff?.text });
  const [error, setError] = useState<string | null>(null);
  const r = useAsync(() => (input.trim() ? import("../../lib/heavy/x509.heavy").then((m) => m.readCertificates(input)) : null), [input]);
  const load = (f: OpenedFile) => {
    let text: string | null = null;
    try {
      text = decodeText(f.bytes);
    } catch {
      /* DER */
    }
    setInput(text ?? toPem(f.bytes));
    setError(null);
  };
  const { dragging, dropProps } = useFileDrop(load, setError);
  const problem = error ?? r.error;

  return (
    <ToolPage>
      <ToolBar
        end={
          <Button size="sm" variant="ghost" icon={FileText} onClick={() => setInput(SAMPLE)}>
            Sample
          </Button>
        }
      >
        <Button icon={FolderOpen} onClick={() => void openFile("Certificate", EXTS).then((f) => f && load(f), (e) => setError((e as Error).message))}>
          Open…
        </Button>
        <span className="text-sm text-fg-faint">Reads a certificate, a chain or a signing request. It doesn't check trust.</span>
      </ToolBar>
      {problem && <Notice>{problem}</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 flex rounded-lg", dragging && "ring-2 ring-accent")}>
        <Split>
          <EditorPane title="PEM" value={input} onChange={setInput} wrap placeholder="-----BEGIN CERTIFICATE-----" autoFocus />
          <div className="min-h-0 overflow-auto flex flex-col gap-3">
            {r.value && !problem ? r.value.map((c, i) => <Certificate key={i} c={c} now={Date.now()} />) : <Panel title="Details" className="flex-1"><EmptyState icon={ScrollText} title="Paste, open or drop a certificate" /></Panel>}
          </div>
        </Split>
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "x509",
  name: "Certificate Viewer",
  category: "Encoders",
  description: "Read X.509 certificates, chains and signing requests",
  icon: ScrollText,
  keywords: ["x509", "certificate", "ssl", "tls", "pem", "crt", "csr", "expiry", "san", "fingerprint"],
  component: X509,
};

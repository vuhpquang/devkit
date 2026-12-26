import protobuf from "protobufjs";

/** Message types in a .proto file, outermost first. */
export function messageTypes(proto: string): string[] {
  const out: string[] = [];
  const walk = (ns: protobuf.NamespaceBase) => {
    for (const o of ns.nestedArray) {
      if (o instanceof protobuf.Type) out.push(o.fullName.replace(/^\./, ""));
      if (o instanceof protobuf.Namespace) walk(o);
    }
  };
  walk(protobuf.parse(proto, { keepCase: true }).root);
  return out;
}

export function decodeWith(proto: string, type: string, bytes: Uint8Array): string {
  const T = protobuf.parse(proto, { keepCase: true }).root.resolveAll().lookupType(type);
  return JSON.stringify(T.toObject(T.decode(bytes), { longs: String, enums: String, bytes: String, oneofs: false }), null, 2);
}

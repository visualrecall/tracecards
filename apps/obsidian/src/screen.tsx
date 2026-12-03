import { type Host, HostContext } from "@tracecards/ui";
import { type ReactNode, StrictMode } from "react";

/** A screen as each view and modal renders it: in strict mode, with the host its parts use. */
export function screen(host: Host, node: ReactNode): ReactNode {
  return (
    <StrictMode>
      <HostContext value={host}>{node}</HostContext>
    </StrictMode>
  );
}

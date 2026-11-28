import { type ReactNode, useState } from "react";
import { useHost } from "./host";
import { Icon } from "./Icon";
import { ICONS } from "./icons";

/** A tip, given the Cmd or Ctrl way of writing a key on this platform. */
type Tip = (modKey: (key: string) => string) => ReactNode;

/** The tips, one shown at a time. A new one is a line added here. */
const TIPS: readonly Tip[] = [
  (modKey) => (
    <>
      In the Tracecards tab, <kbd>{modKey("K")}</kbd> searches your cards.
    </>
  ),
  () => (
    <>
      With a deck selected, <kbd>Space</kbd> browses its cards.
    </>
  ),
];

/**
 * A tip for the card form: one of these, picked at random each time the form opens. Not shown for
 * now; it's kept for when the tips are wanted.
 */
export function FormTip() {
  const host = useHost();
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]!);
  return (
    <div className="tracecards-form-tip">
      <p>
        <Icon name={ICONS.tip} />
        <span>{tip(host.modKey)}</span>
      </p>
    </div>
  );
}

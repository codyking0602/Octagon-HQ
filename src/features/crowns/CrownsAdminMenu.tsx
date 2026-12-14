import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";

export function CrownsAdminMenu({ owner }: { owner: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const location = useLocation();
  useEffect(() => {
    if (!owner) return;
    // Safari may blur the summary with relatedTarget=null before a link's
    // click. Close on an actual outside pointer press, not on focus loss.
    const outside = (event: PointerEvent) => {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [owner]);
  if (!owner) return null;
  return <details key={location.key} ref={menu} className="crowns-admin"
    onKeyDown={event => {
      if (event.key === "Escape" && event.currentTarget.open) {
        event.preventDefault();
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
    <summary>Admin</summary>
    <div>
      <Link to="/crowns/studio?view=dashboard">Studio</Link>
      <Link to="/crowns/my-cards?view=ownership">Manage ownership</Link>
      <Link to="/crowns/my-cards?view=requests">Request Inbox</Link>
    </div>
  </details>;
}

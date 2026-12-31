import { Link } from "react-router-dom";
import "./SemanticControls.css";

/**
 * Shared semantic navigation action control.
 *
 * Renders a React Router `Link` (native `<a>`) when given a `to` route prop,
 * and a native `<button type="button">` when given an `onClick` action prop.
 */
export default function NavAction({
  to,
  onClick,
  className = "",
  children,
  ...rest
}) {
  const classes = [
    "semantic-control-reset",
    "semantic-nav-action",
    "semantic-focusable",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (to) {
    return (
      <Link to={to} className={classes} onClick={onClick} {...rest}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" className={classes} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}

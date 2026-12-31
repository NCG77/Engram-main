import { Link, useNavigate } from "react-router-dom";
import "./SemanticControls.css";

/**
 * Shared semantic brand logo control.
 *
 * Renders a React Router `Link` (native `<a>`) when navigating to a route, or a
 * native `<button type="button">` when performing an in-page scroll-to-top action.
 */
export default function BrandLogoControl({
  to,
  onClick,
  authAware = false,
  scrollToTopWhenGuest = false,
  className = "",
  title = "Engram",
  children = "Engram",
  ...rest
}) {
  const navigate = useNavigate();
  const hasToken = Boolean(localStorage.getItem("token"));
  const classes = [
    "semantic-control-reset",
    "semantic-brand-control",
    "semantic-focusable",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const resolvedDestination = to
    ? to
    : authAware
      ? hasToken
        ? "/new_page"
        : scrollToTopWhenGuest
          ? null
          : "/"
      : null;

  if (resolvedDestination) {
    const handleLinkClick = (e) => {
      if (onClick) {
        onClick(e);
      }
      if (!e.defaultPrevented && authAware && !to) {
        const liveDestination = localStorage.getItem("token")
          ? "/new_page"
          : scrollToTopWhenGuest
            ? null
            : "/";
        if (liveDestination !== resolvedDestination) {
          e.preventDefault();
          if (liveDestination) {
            navigate(liveDestination);
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }
      }
    };

    return (
      <Link
        to={resolvedDestination}
        className={classes}
        title={title}
        onClick={handleLinkClick}
        {...rest}
      >
        {children}
      </Link>
    );
  }

  const handleButtonClick = (e) => {
    if (onClick) {
      onClick(e);
      return;
    }
    if (authAware && localStorage.getItem("token")) {
      navigate("/new_page");
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <button
      type="button"
      className={classes}
      title={title}
      onClick={handleButtonClick}
      {...rest}
    >
      {children}
    </button>
  );
}

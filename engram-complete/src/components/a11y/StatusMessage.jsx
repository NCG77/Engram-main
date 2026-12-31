import React from "react";

/**
 * Persistent ARIA live-region banner for dynamic status and error announcements.
 * Remains mounted in the DOM so assistive technologies reliably announce updates.
 */
const StatusMessage = ({
  message = "",
  type = "info",
  className = "",
  visuallyHidden = false,
  id,
}) => {
  const normalizedType = type === "error" || type === "success" ? type : "info";
  const isError = normalizedType === "error";
  const hasMessage = Boolean(message && String(message).trim());

  const computedClassName = visuallyHidden
    ? "sr-only"
    : hasMessage
      ? `message-box ${normalizedType} ${className}`.trim()
      : "status-message-empty";

  return (
    <div
      id={id}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      className={computedClassName}
    >
      {hasMessage ? message : ""}
    </div>
  );
};

export default StatusMessage;

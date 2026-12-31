import { useId } from "react";
import "./FormField.css";

const FormField = ({
  label,
  id,
  as = "input",
  type = "text",
  className = "",
  wrapperClassName = "",
  labelClassName = "",
  ...rest
}) => {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const wrapperClasses = ["form-field", wrapperClassName]
    .filter(Boolean)
    .join(" ");
  const labelClasses = ["form-field__label", labelClassName]
    .filter(Boolean)
    .join(" ");
  const controlClasses = ["form-field__control", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapperClasses}>
      <label htmlFor={fieldId} className={labelClasses}>
        {label}
      </label>
      {as === "textarea" ? (
        <textarea id={fieldId} className={controlClasses} {...rest} />
      ) : (
        <input id={fieldId} type={type} className={controlClasses} {...rest} />
      )}
    </div>
  );
};

export default FormField;

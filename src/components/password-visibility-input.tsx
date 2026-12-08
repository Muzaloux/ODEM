"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

type PasswordVisibilityInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  locale?: string;
};

export function PasswordVisibilityInput({ locale = "en", ...inputProps }: PasswordVisibilityInputProps) {
  const [visible, setVisible] = useState(false);
  const fr = locale === "fr";

  return <span className="password-input-wrap">
    <input {...inputProps} type={visible ? "text" : "password"} />
    <button
      type="button"
      className="password-visibility-toggle"
      aria-label={visible ? (fr ? "Masquer le mot de passe" : "Hide password") : (fr ? "Afficher le mot de passe" : "Show password")}
      aria-pressed={visible}
      onClick={() => setVisible((current) => !current)}
    >
      {visible ? <EyeOff aria-hidden="true"/> : <Eye aria-hidden="true"/>}
    </button>
  </span>;
}

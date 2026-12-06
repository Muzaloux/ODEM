import Image from "next/image";
import Link from "next/link";
import logo from "@/odemlogo.png";

export function BrandLockup({
  href,
  subtitle = "Business Suite",
  className = "",
}: {
  href: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <Link className={`brand-lockup ${className}`.trim()} href={href} aria-label={`ETS ODEM ${subtitle}`}>
      <span className="brand-mark">
        <Image src={logo} alt="" priority width={58} height={58} sizes="58px" />
      </span>
      <span className="brand-copy">
        <strong>ODEM</strong>
        <small>{subtitle}</small>
      </span>
    </Link>
  );
}

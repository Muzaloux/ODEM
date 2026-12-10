import Image from "next/image";
import logo from "@/odemlogo.png";

export function SiteLoading() {
  return (
    <main className="site-loading-screen" role="status" aria-live="polite" aria-busy="true">
      <div className="site-loading-bar">
        <Image className="site-loading-logo" src={logo} alt="ODEM" priority width={100} height={98} />
        <span className="site-loading-track" aria-hidden="true"><span /></span>
      </div>
      <span className="visually-hidden">Loading · Chargement</span>
    </main>
  );
}

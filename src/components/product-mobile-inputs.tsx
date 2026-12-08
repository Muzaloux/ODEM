"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";

type Detector = new () => { detect(image: ImageBitmap): Promise<Array<{ rawValue: string }>> };
const detector = () => (window as Window & { BarcodeDetector?: Detector }).BarcodeDetector;

export function ProductBarcodeInput({ locale, defaultValue, maxLength }: { locale: string; defaultValue?: string; maxLength: number }) {
  const input = useRef<HTMLInputElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const [supported, setSupported] = useState(false);
  const [notice, setNotice] = useState("");
  const fr = locale === "fr";
  useEffect(() => { setSupported(Boolean(detector())); }, []);

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    const BarcodeDetector = detector();
    if (!file || !BarcodeDetector) return;
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const [result] = await new BarcodeDetector().detect(bitmap);
        if (!result?.rawValue || result.rawValue.length > maxLength || !input.current) throw new Error();
        input.current.value = result.rawValue;
        setNotice(fr ? "Code-barres lu." : "Barcode read.");
      } finally {
        bitmap.close();
      }
    } catch {
      setNotice(fr ? "Code illisible. Saisissez-le manuellement." : "Barcode unreadable. Enter it manually.");
    }
  }

  return <div className="product-mobile-input">
    <label>{fr ? "Code-barres" : "Barcode"}<input ref={input} name="barcode" maxLength={maxLength} defaultValue={defaultValue} /></label>
    {supported && <>
      <input ref={photo} type="file" hidden accept="image/*" capture="environment" onChange={(event) => void read(event)} />
      <button className="admin-secondary-action" type="button" onClick={() => photo.current?.click()}>{fr ? "Scanner depuis une photo" : "Scan from a photo"}</button>
    </>}
    {notice && <small role="status">{notice}</small>}
  </div>;
}

export function ProductImageInput({ locale, name }: { locale: string; name: string }) {
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const fr = locale === "fr";
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  useEffect(() => {
    const form = gallery.current?.form;
    const reset = () => setFiles([]);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  function updatePreviews() {
    setFiles([...Array.from(gallery.current?.files ?? []), ...Array.from(camera.current?.files ?? [])].slice(0, 5));
  }
  return <div className="product-image-upload">
    <label>{fr ? "Images du produit" : "Product images"}<input ref={gallery} name={name} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={updatePreviews} /></label>
    <input ref={camera} name={name} type="file" hidden accept="image/jpeg,image/png,image/webp" capture="environment" onChange={updatePreviews} />
    <button className="admin-secondary-action" type="button" onClick={() => camera.current?.click()}>{fr ? "Prendre une photo" : "Take a photo"}</button>
    {previews.length > 0 && <div className="employee-actions">{previews.map((url) => <Image key={url} src={url} alt="" width={64} height={64} unoptimized className="admin-product-thumbnail" />)}</div>}
  </div>;
}

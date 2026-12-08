export function productImageSrc(storageKey: string) {
  const match = /^\/catalogue\/([a-z0-9-]+\.(?:jpe?g|png|webp))$/i.exec(storageKey);
  return match ? `/api/portal/media/${match[1]}` : storageKey;
}

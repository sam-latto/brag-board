import { useCallback, useEffect, useRef, useState } from 'react';

export interface BlobWithUrl {
  blob: Blob;
  /** A temporary URL for showing the blob in this tab. */
  url: string;
}

/**
 * Holds a Blob together with a URL for previewing it. The URL is released
 * when the Blob is replaced or removed, or when the component goes away.
 * It starts with `initial`, if given.
 */
export function useBlobWithUrl(initial?: Blob): [BlobWithUrl | undefined, (blob: Blob | undefined) => void] {
  const [value, setValue] = useState<BlobWithUrl>();

  useEffect(() => {
    if (!value) return;
    return () => URL.revokeObjectURL(value.url);
  }, [value]);

  const set = useCallback((blob: Blob | undefined) => {
    setValue(blob ? { blob, url: URL.createObjectURL(blob) } : undefined);
  }, []);

  // Made in an effect, not in useState, so its URL is always released.
  const first = useRef(initial);
  useEffect(() => {
    if (first.current) set(first.current);
  }, [set]);

  return [value, set];
}

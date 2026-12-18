import { useCallback, useEffect, useState } from 'react';

export interface BlobWithUrl {
  blob: Blob;
  /** A temporary URL for showing the blob in this tab. */
  url: string;
}

/**
 * Holds a Blob together with a URL for previewing it. The URL is released
 * when the Blob is replaced or removed, or when the component goes away.
 */
export function useBlobWithUrl(): [BlobWithUrl | undefined, (blob: Blob | undefined) => void] {
  const [value, setValue] = useState<BlobWithUrl>();

  useEffect(() => {
    if (!value) return;
    return () => URL.revokeObjectURL(value.url);
  }, [value]);

  const set = useCallback((blob: Blob | undefined) => {
    setValue(blob ? { blob, url: URL.createObjectURL(blob) } : undefined);
  }, []);

  return [value, set];
}

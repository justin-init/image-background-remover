"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";

import { validateImageDimensions, validateImageFile } from "@/lib/image-validation";

type Phase =
  | "idle"
  | "validating"
  | "ready"
  | "verifying"
  | "uploading"
  | "processing"
  | "success"
  | "error";

type SelectedImage = {
  file: File;
  url: string;
  width: number;
  height: number;
};

type ApiErrorPayload = {
  code?: string;
  message?: string;
  retryAfter?: number;
};

type PendingTurnstile = {
  resolve: (token: string) => void;
  reject: (error: Error) => void;
};

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      appearance: "interaction-only";
      execution: "execute";
      callback: (token: string) => void;
      "error-callback": () => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
    },
  ) => string;
  execute: (widgetId: string) => void;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

class UserFacingError extends Error {}
class CancelledError extends Error {}

export function BackgroundRemover({ siteKey }: { siteKey: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const originalUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestActiveRef = useRef(false);
  const requestVersionRef = useRef(0);
  const widgetContainerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const pendingTurnstileRef = useRef<PendingTurnstile | null>(null);
  const turnstileTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [selectedImage, setSelectedImage] = useState<SelectedImage | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activePreview, setActivePreview] = useState<"original" | "removed">("removed");
  const [turnstileReady, setTurnstileReady] = useState(false);

  const settleTurnstile = useCallback((result: { token?: string; error?: Error }) => {
    if (turnstileTimeoutRef.current) {
      clearTimeout(turnstileTimeoutRef.current);
      turnstileTimeoutRef.current = null;
    }

    const pending = pendingTurnstileRef.current;
    pendingTurnstileRef.current = null;

    if (!pending) {
      return;
    }

    if (result.token) {
      pending.resolve(result.token);
      return;
    }

    pending.reject(result.error ?? new UserFacingError("Security verification failed. Please try again."));
  }, []);

  useEffect(() => {
    if (!siteKey || !turnstileReady || !widgetContainerRef.current || !window.turnstile) {
      return;
    }

    const widgetId = window.turnstile.render(widgetContainerRef.current, {
      sitekey: siteKey,
      action: "remove-background",
      appearance: "interaction-only",
      execution: "execute",
      callback: (token) => settleTurnstile({ token }),
      "error-callback": () =>
        settleTurnstile({ error: new UserFacingError("Security verification failed. Please try again.") }),
      "expired-callback": () =>
        settleTurnstile({ error: new UserFacingError("Security verification expired. Please try again.") }),
      "timeout-callback": () =>
        settleTurnstile({ error: new UserFacingError("Security verification timed out. Please try again.") }),
    });

    widgetIdRef.current = widgetId;

    return () => {
      settleTurnstile({ error: new CancelledError("Security verification was cancelled.") });
      if (window.turnstile && widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
      }
      widgetIdRef.current = null;
    };
  }, [settleTurnstile, siteKey, turnstileReady]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      revokeUrl(originalUrlRef);
      revokeUrl(resultUrlRef);
      settleTurnstile({ error: new CancelledError("Security verification was cancelled.") });
    };
  }, [settleTurnstile]);

  const requestTurnstileToken = useCallback(() => {
    if (!siteKey) {
      return Promise.reject(
        new UserFacingError("Image processing is not configured yet. Add the Turnstile site key to continue."),
      );
    }

    const turnstile = window.turnstile;
    const widgetId = widgetIdRef.current;
    if (!turnstile || !widgetId) {
      return Promise.reject(new UserFacingError("Security verification is still loading. Please try again."));
    }

    settleTurnstile({ error: new CancelledError("A new security check was started.") });
    turnstile.reset(widgetId);

    return new Promise<string>((resolve, reject) => {
      pendingTurnstileRef.current = { resolve, reject };
      turnstileTimeoutRef.current = setTimeout(() => {
        settleTurnstile({ error: new UserFacingError("Security verification timed out. Please try again.") });
      }, 30_000);
      turnstile.execute(widgetId);
    });
  }, [settleTurnstile, siteKey]);

  async function prepareImage(files: File[]) {
    if (files.length !== 1) {
      showSelectionError("Choose one JPG or PNG image at a time.");
      return;
    }

    const file = files[0];
    setErrorMessage(null);
    setPhase("validating");

    try {
      const fileError = validateImageFile(file);
      if (fileError) {
        throw new UserFacingError(fileError);
      }
      const previewUrl = URL.createObjectURL(file);

      try {
        const dimensions = await readImageDimensions(previewUrl);
        const dimensionError = validateImageDimensions(dimensions.width, dimensions.height);
        if (dimensionError) {
          throw new UserFacingError(dimensionError);
        }

        revokeUrl(originalUrlRef);
        revokeUrl(resultUrlRef);
        originalUrlRef.current = previewUrl;
        resultUrlRef.current = null;
        setResultUrl(null);
        setActivePreview("removed");
        setSelectedImage({ file, url: previewUrl, ...dimensions });
        setPhase("ready");
      } catch (error) {
        URL.revokeObjectURL(previewUrl);
        throw error;
      }
    } catch (error) {
      showSelectionError(toUserMessage(error, "We could not read that image. Choose another JPG or PNG."));
    }
  }

  function showSelectionError(message: string) {
    setErrorMessage(message);
    setPhase(selectedImage ? "ready" : "error");
  }

  async function removeBackground() {
    if (!selectedImage || requestActiveRef.current) {
      return;
    }

    requestActiveRef.current = true;
    const requestVersion = ++requestVersionRef.current;
    setErrorMessage(null);
    setPhase("verifying");

    let processingTimer: ReturnType<typeof setTimeout> | null = null;

    try {
      const token = await requestTurnstileToken();
      if (requestVersionRef.current !== requestVersion) {
        throw new CancelledError("This request was cancelled.");
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const payload = new FormData();
      const safeFileName = selectedImage.file.type === "image/png" ? "upload.png" : "upload.jpg";
      payload.append("image_file", selectedImage.file, safeFileName);
      payload.append("size", "auto");
      payload.append("format", "png");

      setPhase("uploading");
      processingTimer = setTimeout(() => setPhase((current) => (current === "uploading" ? "processing" : current)), 500);

      const response = await fetch("/api/remove-background", {
        method: "POST",
        headers: {
          "X-Turnstile-Token": token,
        },
        body: payload,
        cache: "no-store",
        signal: controller.signal,
      });
      if (requestVersionRef.current !== requestVersion) {
        throw new CancelledError("This request was cancelled.");
      }

      if (processingTimer) {
        clearTimeout(processingTimer);
        processingTimer = null;
      }
      setPhase("processing");

      if (!response.ok) {
        throw new UserFacingError(await readApiError(response));
      }

      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      if (!contentType.startsWith("image/png")) {
        throw new UserFacingError("The image service returned an unexpected result. Please try again later.");
      }

      const result = await response.blob();
      if (requestVersionRef.current !== requestVersion) {
        throw new CancelledError("This request was cancelled.");
      }
      if (!result.size) {
        throw new UserFacingError("The image service returned an empty result. Please try again later.");
      }

      const nextResultUrl = URL.createObjectURL(result);
      revokeUrl(resultUrlRef);
      resultUrlRef.current = nextResultUrl;
      setResultUrl(nextResultUrl);
      setActivePreview("removed");
      setPhase("success");
    } catch (error) {
      if (
        requestVersionRef.current !== requestVersion ||
        error instanceof CancelledError ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        return;
      }

      setErrorMessage(toUserMessage(error, "A network error interrupted processing. Please try again."));
      setPhase("error");
    } finally {
      if (processingTimer) {
        clearTimeout(processingTimer);
      }
      if (requestVersionRef.current === requestVersion) {
        abortControllerRef.current = null;
        requestActiveRef.current = false;
        if (window.turnstile && widgetIdRef.current) {
          window.turnstile.reset(widgetIdRef.current);
        }
      }
    }
  }

  function resetTask() {
    requestVersionRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    requestActiveRef.current = false;
    settleTurnstile({ error: new CancelledError("Security verification was cancelled.") });
    if (window.turnstile && widgetIdRef.current) {
      window.turnstile.reset(widgetIdRef.current);
    }
    revokeUrl(originalUrlRef);
    revokeUrl(resultUrlRef);
    setSelectedImage(null);
    setResultUrl(null);
    setErrorMessage(null);
    setActivePreview("removed");
    setIsDragging(false);
    setPhase("idle");
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  function chooseAnotherImage() {
    resetTask();
    window.setTimeout(() => inputRef.current?.click(), 0);
  }

  function downloadResult() {
    if (!resultUrl) {
      return;
    }

    const anchor = document.createElement("a");
    anchor.href = resultUrl;
    anchor.download = createDownloadName();
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  const isBusy = phase === "verifying" || phase === "uploading" || phase === "processing";
  const statusMessage = getStatusMessage(phase, selectedImage);

  return (
    <div className="tool-card" aria-labelledby="tool-title">
      {siteKey ? (
        <Script
          id="cloudflare-turnstile"
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onReady={() => setTurnstileReady(true)}
        />
      ) : null}

      <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] px-5 py-4 sm:px-7">
        <div>
          <p id="tool-title" className="text-base font-extrabold text-[var(--ink)]">Remove a background</p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">One image at a time</p>
        </div>
        <span className="tool-status-pill"><span aria-hidden="true" /> No sign-up</span>
      </div>

      <div className="p-4 sm:p-6">
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png"
          disabled={isBusy || phase === "validating"}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void prepareImage(files);
          }}
          aria-describedby="file-requirements"
        />

        {!selectedImage ? (
          <button
            type="button"
            className={`drop-zone ${isDragging ? "is-dragging" : ""}`}
            disabled={phase === "validating"}
            onClick={() => inputRef.current?.click()}
            onDragEnter={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
              setIsDragging(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setIsDragging(false);
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              void prepareImage(Array.from(event.dataTransfer.files));
            }}
          >
            <span className="upload-icon" aria-hidden="true"><span>↑</span></span>
            <span className="mt-5 text-lg font-extrabold text-[var(--ink)]">
              {phase === "validating" ? "Checking your image…" : "Drop an image here"}
            </span>
            <span className="mt-2 text-sm text-[var(--ink-muted)]">or click to choose a file</span>
            <span className="upload-button-look">Upload Image</span>
            <span id="file-requirements" className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              JPG or PNG · Up to 10 MP and 22 MB
            </span>
          </button>
        ) : (
          <div>
            <div className="preview-stage checkerboard">
              {/* Blob URLs require a standard image element. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={selectedImage.url} alt="Original image preview" />
              {isBusy ? (
                <div className="processing-overlay" aria-hidden="true">
                  <span className="processing-spinner" />
                </div>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-[var(--ink-muted)]">
              <span>{selectedImage.width} × {selectedImage.height} px · {formatFileSize(selectedImage.file.size)}</span>
              {!isBusy && phase !== "success" ? (
                <button className="small-text-button" type="button" onClick={() => inputRef.current?.click()}>
                  Replace image
                </button>
              ) : null}
            </div>

            {isBusy ? <ProcessingSteps phase={phase} /> : null}

            {phase === "success" && resultUrl ? (
              <div className="mt-5">
                <div className="preview-tabs" role="tablist" aria-label="Image preview">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePreview === "original"}
                    className={activePreview === "original" ? "is-active" : ""}
                    onClick={() => setActivePreview("original")}
                  >
                    Original
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePreview === "removed"}
                    className={activePreview === "removed" ? "is-active" : ""}
                    onClick={() => setActivePreview("removed")}
                  >
                    Background removed
                  </button>
                </div>
                <div className={`result-stage ${activePreview === "removed" ? "checkerboard" : "result-stage-original"}`}>
                  {/* Blob URLs require a standard image element. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePreview === "removed" ? resultUrl : selectedImage.url}
                    alt={activePreview === "removed" ? "Image with transparent background" : "Original image"}
                  />
                </div>
              </div>
            ) : null}
          </div>
        )}

        {errorMessage ? (
          <div className="error-message mt-4" role="alert">
            <span aria-hidden="true">!</span>
            <p>{errorMessage}</p>
          </div>
        ) : null}

        {selectedImage ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {phase === "success" && resultUrl ? (
              <>
                <button className="primary-action" type="button" onClick={downloadResult}>Download PNG</button>
                <button className="secondary-action" type="button" onClick={chooseAnotherImage}>Choose Another Image</button>
              </>
            ) : isBusy ? (
              <>
                <button className="primary-action" type="button" disabled>{getBusyButtonLabel(phase)}</button>
                <button className="secondary-action" type="button" onClick={resetTask}>Cancel</button>
              </>
            ) : (
              <>
                <button
                  className="primary-action"
                  type="button"
                  disabled={!siteKey || phase === "validating"}
                  onClick={() => void removeBackground()}
                >
                  Remove Background
                </button>
                <button className="secondary-action" type="button" onClick={resetTask}>Reset</button>
              </>
            )}
          </div>
        ) : null}

        {selectedImage && !siteKey ? (
          <p className="mt-3 text-center text-xs leading-5 text-[var(--ink-muted)]">
            Processing is disabled until the public Turnstile site key is configured.
          </p>
        ) : null}

        <div ref={widgetContainerRef} className="turnstile-slot" aria-label="Security verification" />
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{statusMessage}</p>
      </div>
    </div>
  );
}

function ProcessingSteps({ phase }: { phase: Phase }) {
  const activeIndex = phase === "verifying" ? 0 : phase === "uploading" ? 1 : 2;
  const steps = ["Verifying", "Uploading", "Removing background"];

  return (
    <div className="processing-steps" aria-hidden="true">
      {steps.map((step, index) => (
        <div className={index <= activeIndex ? "is-active" : ""} key={step}>
          <span>{index < activeIndex ? "✓" : index + 1}</span>
          <p>{step}</p>
        </div>
      ))}
    </div>
  );
}

function readImageDimensions(url: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new UserFacingError("This image has invalid dimensions. Choose another image."));
        return;
      }
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => reject(new UserFacingError("This file could not be decoded as an image."));
    image.src = url;
  });
}

async function readApiError(response: Response) {
  const fallback = "Image processing failed. Please choose another image or try again later.";
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return fallback;
  }

  try {
    const payload = (await response.json()) as ApiErrorPayload;
    if (typeof payload.message !== "string" || !payload.message.trim()) {
      return fallback;
    }
    if (response.status === 429 && typeof payload.retryAfter === "number") {
      return `${payload.message} Try again in about ${payload.retryAfter} seconds.`;
    }
    return payload.message;
  } catch {
    return fallback;
  }
}

function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function createDownloadName() {
  const now = new Date();
  const timestamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ].join("");
  return `background-removed-${timestamp}.png`;
}

function getStatusMessage(phase: Phase, selectedImage: SelectedImage | null) {
  switch (phase) {
    case "validating":
      return "Validating the selected image.";
    case "ready":
      return selectedImage ? "Image ready. Choose Remove Background to continue." : "Choose an image.";
    case "verifying":
      return "Running security verification.";
    case "uploading":
      return "Uploading the image for processing.";
    case "processing":
      return "Removing the image background.";
    case "success":
      return "Background removal complete. The PNG is ready to download.";
    case "error":
      return "Processing could not be completed.";
    default:
      return "Choose a JPG or PNG image to begin.";
  }
}

function getBusyButtonLabel(phase: Phase) {
  if (phase === "verifying") {
    return "Verifying…";
  }
  if (phase === "uploading") {
    return "Uploading…";
  }
  return "Removing Background…";
}

function toUserMessage(error: unknown, fallback: string) {
  return error instanceof UserFacingError ? error.message : fallback;
}

function revokeUrl(ref: { current: string | null }) {
  if (ref.current) {
    URL.revokeObjectURL(ref.current);
    ref.current = null;
  }
}

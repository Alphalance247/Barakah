"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import {
  apiRequest,
  clearAuthSession,
  type AuthUser,
} from "@/lib/apiClient";

const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_REEL_SECONDS = 180; // 3 minutes
const MAX_CAROUSEL_IMAGES = 10;

interface StudioCreator {
  id: string;
  username: string;
  full_name: string;
  badge_title: string;
  specialty: string;
  avatar_url: string;
  is_verified_creator: boolean;
  uploads_count: number;
}

interface StudioTopic {
  id: string;
  title: string;
}

interface StudioRecentClip {
  id: string;
  format: string;
  title: string;
  caption: string;
  category_label: string;
  duration_seconds: number;
  verification_status: string;
  poster_url: string;
  views_count: number;
  likes_count: number;
  created_at_iso: string;
  clip_path: string;
}

interface LocalSelectedFile {
  file: File;
  previewUrl: string;
  kind: "video" | "image";
  durationSeconds?: number;
}

interface PublishedBanner {
  clipId: string;
  title: string;
  format: string;
  durationSeconds: number;
  clipPath: string;
}

const FALLBACK_TOPICS = [
  "Quran Tadabbur",
  "Prayer & Khushu",
  "Duas & Adhkar",
  "Seerah & History",
  "Akhlaq & Character",
  "Tazkiyah",
  "Family & Community",
];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function VerifiedCreatorStudio() {
  const queryClient = useQueryClient();
  const loginDialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Auth state
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [creator, setCreator] = useState<StudioCreator | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Composer state
  const [uploadMode, setUploadMode] = useState<"REEL" | "POST">("REEL");
  const [selectedFiles, setSelectedFiles] = useState<LocalSelectedFile[]>([]);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[]>([
    "Quran Tadabbur",
  ]);
  const [scholarName, setScholarName] = useState("");
  const [quranRef, setQuranRef] = useState("");
  const [aspectRatio, setAspectRatio] = useState<"fill" | "fit">("fill");
  const [allowComments, setAllowComments] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProgressLabel, setUploadProgressLabel] = useState<string | null>(
    null
  );
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishedBanner, setPublishedBanner] =
    useState<PublishedBanner | null>(null);

  // Verify creator session on mount
  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const res = await apiRequest<{
          authenticated: boolean;
          creator: StudioCreator | null;
        }>("/creator-studio/session", {
          method: "GET",
          silentErrorToast: true,
        });
        if (!active) return;
        if (res.authenticated && res.creator) {
          setCreator(res.creator);
        } else {
          setCreator(null);
        }
      } catch {
        if (active) setCreator(null);
      } finally {
        if (active) setIsCheckingSession(false);
      }
    }
    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  // Control native login modal strictly when unauthenticated
  useEffect(() => {
    const dialog = loginDialogRef.current;
    if (!dialog || isCheckingSession) return;
    if (!creator) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Already open
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [creator, isCheckingSession]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const topicsQuery = useQuery({
    queryKey: ["studio-topics"],
    enabled: Boolean(creator),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await apiRequest<{ topics: StudioTopic[] }>("/auth/topics", {
        method: "GET",
        silentErrorToast: true,
      });
      return (res.topics ?? []).map((t) => t.title).filter(Boolean);
    },
  });

  const recentQuery = useQuery({
    queryKey: ["studio-recent-clips", creator?.id],
    enabled: Boolean(creator),
    queryFn: () =>
      apiRequest<StudioRecentClip[]>("/creator-studio/recent", {
        method: "GET",
        silentErrorToast: true,
      }),
  });

  const loginMutation = useMutation({
    mutationFn: async () =>
      apiRequest<{
        status: string;
        creator: StudioCreator;
        user?: AuthUser;
      }>("/creator-studio/login", {
        method: "POST",
        data: {
          email: loginEmail.trim().toLowerCase(),
          password: loginPassword,
        },
        silentErrorToast: true,
      }),
    onMutate: () => {
      setLoginError(null);
    },
    onSuccess: (res) => {
      setCreator(res.creator);
      setLoginPassword("");
      setLoginError(null);
    },
    onError: (err) => {
      setLoginError(
        err instanceof Error
          ? err.message
          : "Invalid creator credentials or account does not have studio access."
      );
    },
  });

  const handleLogout = async () => {
    try {
      await apiRequest("/creator-studio/logout", {
        method: "POST",
        silentErrorToast: true,
      });
    } catch {
      // Clear client state even if offline
    }
    clearAuthSession();
    setCreator(null);
    setPublishedBanner(null);
    queryClient.removeQueries({ queryKey: ["studio-recent-clips"] });
  };

  const clearSelectedFiles = () => {
    selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    setSelectedFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleModeSwitch = (nextMode: "REEL" | "POST") => {
    if (nextMode === uploadMode) return;
    clearSelectedFiles();
    setUploadError(null);
    setUploadMode(nextMode);
  };

  const probeVideoDuration = (url: string): Promise<number | undefined> =>
    new Promise((resolve) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        const dur = Number.isFinite(video.duration) ? video.duration : undefined;
        resolve(dur);
      };
      video.onerror = () => resolve(undefined);
      video.src = url;
    });

  const handleFilesChosen = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setPublishedBanner(null);

    const incoming = Array.from(fileList);

    if (uploadMode === "REEL") {
      const file = incoming[0];
      if (!file.type.startsWith("video/")) {
        setUploadError("Please choose a valid video file (MP4, MOV, or WebM) for Reels.");
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(
          `Video exceeds the 100 MB limit (${formatBytes(file.size)}). Please compress or shorten it.`
        );
        return;
      }
      clearSelectedFiles();
      const previewUrl = URL.createObjectURL(file);
      const durationSeconds = await probeVideoDuration(previewUrl);
      setSelectedFiles([{ file, previewUrl, kind: "video", durationSeconds }]);
      return;
    }

    // Photo / Carousel mode
    const validImages: LocalSelectedFile[] = [];
    for (const file of incoming) {
      if (!file.type.startsWith("image/")) {
        setUploadError("Photo posts accept image files only (JPG, PNG, or WebP).");
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(
          `${file.name} exceeds the 100 MB limit (${formatBytes(file.size)}).`
        );
        continue;
      }
      validImages.push({
        file,
        previewUrl: URL.createObjectURL(file),
        kind: "image",
      });
    }

    if (validImages.length > 0) {
      setSelectedFiles((prev) => {
        const merged = [...prev, ...validImages].slice(0, MAX_CAROUSEL_IMAGES);
        return merged;
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFileAt = (idx: number) => {
    setSelectedFiles((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const toggleTopic = (topicName: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topicName)
        ? prev.length > 1
          ? prev.filter((t) => t !== topicName)
          : prev
        : [...prev, topicName]
    );
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublishing || !creator) return;
    setUploadError(null);
    setPublishedBanner(null);

    if (selectedFiles.length === 0) {
      setUploadError(
        uploadMode === "REEL"
          ? "Please select a video file to publish."
          : "Please select at least one image to publish."
      );
      return;
    }
    if (!caption.trim()) {
      setUploadError("Please add a short caption or reflection.");
      return;
    }
    if (selectedTopics.length === 0) {
      setUploadError("Please select at least one topic.");
      return;
    }

    setIsPublishing(true);
    const uploadedIds: string[] = [];

    try {
      for (let i = 0; i < selectedFiles.length; i += 1) {
        const item = selectedFiles[i];
        setUploadProgressLabel(
          selectedFiles.length > 1
            ? `Uploading file ${i + 1} of ${selectedFiles.length}...`
            : "Uploading media..."
        );
        const formData = new FormData();
        formData.append("file", item.file);

        const uploaded = await apiRequest<{
          status: string;
          upload_id: string;
        }>("/creator-studio/upload-media", {
          method: "POST",
          data: formData,
          timeout: 300000,
          silentErrorToast: true,
          onUploadProgress: (evt) => {
            if (evt.total && evt.total > 0) {
              const pct = Math.min(
                99,
                Math.round((evt.loaded / evt.total) * 100)
              );
              setUploadProgressLabel(
                selectedFiles.length > 1
                  ? `Uploading file ${i + 1}/${selectedFiles.length} (${pct}%)...`
                  : `Uploading media (${pct}%)...`
              );
            }
          },
        });
        uploadedIds.push(uploaded.upload_id);
      }

      setUploadProgressLabel("Processing & publishing live...");
      const published = await apiRequest<{
        status: string;
        clip_id: string;
        format: string;
        title: string;
        duration_seconds: number;
        clip_path: string;
      }>("/creator-studio/publish", {
        method: "POST",
        timeout: 300000,
        silentErrorToast: true,
        data: {
          format: uploadMode,
          aspect_ratio: aspectRatio,
          title: title.trim(),
          caption: caption.trim(),
          upload_ids: uploadedIds,
          topics: selectedTopics,
          scholar_name: scholarName.trim(),
          quran_reference: quranRef.trim(),
          allow_tadabbur: allowComments,
          share_global_explore: true,
        },
      });

      setPublishedBanner({
        clipId: published.clip_id,
        title: published.title,
        format: published.format,
        durationSeconds: published.duration_seconds,
        clipPath: published.clip_path,
      });

      // Reset composer cleanly for rapid back-to-back uploads
      clearSelectedFiles();
      setTitle("");
      setCaption("");
      setScholarName("");
      setQuranRef("");
      setCreator((prev) =>
        prev ? { ...prev, uploads_count: prev.uploads_count + 1 } : prev
      );
      queryClient.invalidateQueries({ queryKey: ["studio-recent-clips"] });
      queryClient.invalidateQueries({ queryKey: ["home-feed"] });
    } catch (err) {
      if (uploadedIds.length > 0) {
        apiRequest("/creator-studio/discard-uploads", {
          method: "POST",
          data: { upload_ids: uploadedIds },
          silentErrorToast: true,
        }).catch(() => {});
      }
      setUploadError(
        err instanceof Error
          ? err.message
          : "Upload failed. Please try again."
      );
    } finally {
      setIsPublishing(false);
      setUploadProgressLabel(null);
    }
  };

  const topicChoices =
    topicsQuery.data && topicsQuery.data.length > 0
      ? topicsQuery.data
      : FALLBACK_TOPICS;

  const videoDurationOverCap =
    uploadMode === "REEL" &&
    Boolean(
      selectedFiles[0]?.durationSeconds &&
        selectedFiles[0].durationSeconds > MAX_REEL_SECONDS
    );

  if (isCheckingSession) {
    return (
      <main className="min-h-screen bg-surface text-on-surface flex items-center justify-center px-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-primary-dark">
            <MaterialIcon
              name="progress_activity"
              className="text-2xl animate-spin"
            />
          </div>
          <p className="text-base font-medium text-on-surface-variant">
            Checking studio access...
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased">
      {/* Mandatory Verified Creator Login Modal (native <dialog>) */}
      <dialog
        ref={loginDialogRef}
        aria-labelledby="studio-login-title"
        onCancel={(e) => {
          // Keep modal locked while unauthenticated
          e.preventDefault();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-surface-container-lowest text-on-surface p-6 shadow-2xl border border-surface-container-high backdrop:bg-black/75 backdrop:backdrop-blur-xs"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!loginEmail.trim() || !loginPassword || loginMutation.isPending)
              return;
            loginMutation.mutate();
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-12 h-12 rounded-2xl bg-primary-fixed/50 text-primary-dark flex items-center justify-center">
              <MaterialIcon name="verified" filled className="text-2xl text-secondary" />
            </div>
            <h1
              id="studio-login-title"
              className="text-xl font-bold text-on-surface"
            >
              Verified Creator Studio
            </h1>
            <p className="text-sm leading-5 text-on-surface-variant">
              Sign in with the creator credentials provided to you.
            </p>
          </div>

          {loginError && (
            <p
              role="alert"
              className="text-sm leading-5 font-medium text-error bg-error-container/70 px-3.5 py-2.5 rounded-xl text-center"
            >
              {loginError}
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="studio-email"
              className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Email
            </label>
            <input
              id="studio-email"
              type="email"
              required
              autoComplete="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="creator@example.com"
              className="w-full min-h-12 px-4 rounded-2xl bg-surface-container-low border border-surface-container-high text-base text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="studio-password"
              className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Password
            </label>
            <div className="relative flex items-center">
              <input
                id="studio-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full min-h-12 pl-4 pr-12 rounded-2xl bg-surface-container-low border border-surface-container-high text-base text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-container"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-1 w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <MaterialIcon
                  name={showPassword ? "visibility_off" : "visibility"}
                  className="text-xl"
                />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={
              loginMutation.isPending || !loginEmail.trim() || !loginPassword
            }
            className="w-full min-h-12 mt-1 px-6 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-base font-semibold shadow-md transition-all active:scale-[0.99] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <span>
              {loginMutation.isPending ? "Signing In..." : "Sign In to Studio"}
            </span>
            <MaterialIcon
              name={
                loginMutation.isPending ? "progress_activity" : "arrow_forward"
              }
              className={`text-lg ${loginMutation.isPending ? "animate-spin" : ""}`}
            />
          </button>
        </form>
      </dialog>

      {/* Only render Studio workspace once authenticated as a Verified Creator */}
      {creator && (
        <>
          <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-xl border-b border-surface-container-high">
            <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary flex items-center justify-center shrink-0">
                  <MaterialIcon name="verified" filled className="text-xl text-secondary-fixed" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-bold text-on-surface truncate">
                      {creator.full_name}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-secondary-fixed/70 text-on-secondary-fixed shrink-0">
                      Verified
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant truncate">
                    @{creator.username} • Creator Studio
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href="/feed"
                  className="min-h-11 px-3.5 rounded-full bg-surface-container text-primary-dark hover:bg-surface-container-high text-sm font-semibold inline-flex items-center gap-1 transition-colors"
                >
                  <span>Feed</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="min-h-11 px-3.5 rounded-full bg-surface-container-low border border-surface-container-high text-on-surface-variant hover:text-error text-sm font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <MaterialIcon name="logout" className="text-base" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </header>

          <main className="max-w-3xl mx-auto px-4 py-6 pb-20 flex flex-col gap-6">
            {/* Status Capabilities Strip */}
            <section className="rounded-2xl bg-surface-container-low border border-surface-container-high p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-primary-dark">
                <MaterialIcon name="electric_bolt" filled className="text-lg text-secondary" />
                <span>Direct Publish Active — Unlimited uploads, AI check bypassed</span>
              </div>
              <span className="text-xs font-medium text-on-surface-variant">
                Max 3:00 per Reel • 100 MB per file
              </span>
            </section>

            {/* Instant Publish Success Banner */}
            {publishedBanner && (
              <div
                role="status"
                className="rounded-2xl bg-primary-fixed/40 border border-primary-container/50 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MaterialIcon
                    name="check_circle"
                    filled
                    className="text-2xl text-primary-dark shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-primary-dark">
                      Published live to feed!
                    </p>
                    <p className="text-xs text-on-surface-variant truncate">
                      {publishedBanner.title} (
                      {publishedBanner.format === "REEL"
                        ? formatDuration(publishedBanner.durationSeconds)
                        : "Photo Post"}
                      )
                    </p>
                  </div>
                </div>
                <Link
                  href={publishedBanner.clipPath}
                  className="min-h-11 px-4 rounded-full bg-primary-container text-on-primary text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-primary-dark transition-colors"
                >
                  <span>View Live Clip</span>
                  <MaterialIcon name="arrow_forward" className="text-base" />
                </Link>
              </div>
            )}

            {/* Main Upload Form */}
            <form
              onSubmit={(e) => void handlePublish(e)}
              className="rounded-2xl bg-surface-container-lowest border border-surface-container-high p-5 sm:p-6 shadow-xs flex flex-col gap-5"
            >
              {/* Format Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-surface-container">
                <button
                  type="button"
                  onClick={() => handleModeSwitch("REEL")}
                  className={`min-h-12 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    uploadMode === "REEL"
                      ? "bg-primary-container text-on-primary shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <MaterialIcon name="movie" className="text-lg" />
                  <span>Short Video (Reel)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch("POST")}
                  className={`min-h-12 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    uploadMode === "POST"
                      ? "bg-primary-container text-on-primary shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <MaterialIcon name="photo_library" className="text-lg" />
                  <span>Photo / Carousel</span>
                </button>
              </div>

              {/* Media Dropzone / Preview */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={uploadMode === "REEL" ? "video/*" : "image/*"}
                  multiple={uploadMode === "POST"}
                  onChange={(e) => void handleFilesChosen(e.target.files)}
                  className="hidden"
                />

                {selectedFiles.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-40 rounded-2xl border-2 border-dashed border-outline-variant hover:border-primary-container bg-surface-container-low/70 hover:bg-surface-container-low p-6 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-surface-container text-primary-dark flex items-center justify-center">
                      <MaterialIcon
                        name={
                          uploadMode === "REEL"
                            ? "video_library"
                            : "add_photo_alternate"
                        }
                        className="text-2xl"
                      />
                    </div>
                    <p className="text-base font-semibold text-on-surface">
                      {uploadMode === "REEL"
                        ? "Choose a short video (MP4, MOV, WebM)"
                        : "Choose 1 to 10 images (JPG, PNG, WebP)"}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {uploadMode === "REEL"
                        ? "Up to 100 MB • Videos over 3:00 are automatically trimmed to 3:00"
                        : "Up to 100 MB per image • EXIF location metadata is stripped automatically"}
                    </p>
                  </button>
                ) : uploadMode === "REEL" ? (
                  <div className="rounded-2xl bg-black/95 overflow-hidden relative flex flex-col items-center">
                    <video
                      src={selectedFiles[0].previewUrl}
                      controls
                      playsInline
                      className="max-h-96 w-full object-contain"
                    />
                    <div className="w-full px-4 py-2.5 bg-surface-container flex items-center justify-between gap-2">
                      <div className="text-xs text-on-surface-variant truncate">
                        <span className="font-semibold text-on-surface">
                          {selectedFiles[0].file.name}
                        </span>{" "}
                        • {formatBytes(selectedFiles[0].file.size)}
                        {selectedFiles[0].durationSeconds
                          ? ` • ${formatDuration(selectedFiles[0].durationSeconds)}`
                          : ""}
                      </div>
                      <button
                        type="button"
                        onClick={clearSelectedFiles}
                        className="min-h-10 px-3 rounded-full text-xs font-semibold text-error hover:bg-error-container/40 cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                    {videoDurationOverCap && (
                      <div className="w-full px-4 py-2 bg-secondary-fixed/60 text-on-secondary-fixed text-xs font-medium">
                        This video is longer than 3:00 — it will automatically be
                        trimmed to 3:00 when published.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                      {selectedFiles.map((item, idx) => (
                        <div
                          key={item.previewUrl}
                          className="relative aspect-square rounded-xl overflow-hidden bg-surface-container border border-surface-container-high"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.previewUrl}
                            alt={`Slide ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removeFileAt(idx)}
                            aria-label={`Remove image ${idx + 1}`}
                            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                          >
                            <MaterialIcon name="close" className="text-sm" />
                          </button>
                        </div>
                      ))}
                      {selectedFiles.length < MAX_CAROUSEL_IMAGES && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="aspect-square rounded-xl border-2 border-dashed border-outline-variant hover:border-primary-container flex flex-col items-center justify-center gap-1 text-on-surface-variant hover:text-primary-dark cursor-pointer"
                        >
                          <MaterialIcon name="add" className="text-2xl" />
                          <span className="text-[11px] font-semibold">Add</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Caption */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="studio-caption"
                  className="text-sm font-semibold text-on-surface"
                >
                  Caption / Reflection <span className="text-error">*</span>
                </label>
                <textarea
                  id="studio-caption"
                  rows={3}
                  maxLength={1000}
                  required
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a concise, beneficial reminder or summary..."
                  className="w-full p-3.5 rounded-2xl bg-surface-container-low border border-surface-container-high text-base text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-container resize-y"
                />
              </div>

              {/* Topics */}
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-on-surface">
                  Topics <span className="text-error">*</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  {topicChoices.map((topicName) => {
                    const active = selectedTopics.includes(topicName);
                    return (
                      <button
                        key={topicName}
                        type="button"
                        onClick={() => toggleTopic(topicName)}
                        className={`min-h-11 px-3.5 rounded-full text-sm font-semibold transition-colors cursor-pointer border ${
                          active
                            ? "bg-primary-container text-on-primary border-primary-container"
                            : "bg-surface-container-low text-on-surface border-surface-container-high hover:bg-surface-container"
                        }`}
                      >
                        {topicName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Metadata Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="studio-title"
                    className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
                  >
                    Title (optional)
                  </label>
                  <input
                    id="studio-title"
                    type="text"
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Auto-filled from caption if blank"
                    className="w-full min-h-12 px-3.5 rounded-2xl bg-surface-container-low border border-surface-container-high text-base text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-container"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="studio-scholar"
                    className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
                  >
                    Speaker / Scholar Credit (optional)
                  </label>
                  <input
                    id="studio-scholar"
                    type="text"
                    maxLength={150}
                    value={scholarName}
                    onChange={(e) => setScholarName(e.target.value)}
                    placeholder={`Defaults to @${creator.username}`}
                    className="w-full min-h-12 px-3.5 rounded-2xl bg-surface-container-low border border-surface-container-high text-base text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-container"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="studio-ref"
                    className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
                  >
                    Qur&apos;an / Hadith Reference (optional)
                  </label>
                  <input
                    id="studio-ref"
                    type="text"
                    maxLength={140}
                    value={quranRef}
                    onChange={(e) => setQuranRef(e.target.value)}
                    placeholder="e.g. Surah Al-Baqarah 2:286"
                    className="w-full min-h-12 px-3.5 rounded-2xl bg-surface-container-low border border-surface-container-high text-base text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-container"
                  />
                </div>

                {/* Framing & Comments Controls */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  {uploadMode === "REEL" && (
                    <div className="inline-flex rounded-full bg-surface-container p-1">
                      <button
                        type="button"
                        onClick={() => setAspectRatio("fill")}
                        className={`min-h-10 px-3.5 rounded-full text-xs font-semibold cursor-pointer ${
                          aspectRatio === "fill"
                            ? "bg-primary-container text-on-primary"
                            : "text-on-surface-variant"
                        }`}
                      >
                        Fill
                      </button>
                      <button
                        type="button"
                        onClick={() => setAspectRatio("fit")}
                        className={`min-h-10 px-3.5 rounded-full text-xs font-semibold cursor-pointer ${
                          aspectRatio === "fit"
                            ? "bg-primary-container text-on-primary"
                            : "text-on-surface-variant"
                        }`}
                      >
                        Fit
                      </button>
                    </div>
                  )}

                  <label className="min-h-12 inline-flex items-center gap-2 text-sm font-medium text-on-surface cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allowComments}
                      onChange={(e) => setAllowComments(e.target.checked)}
                      className="w-5 h-5 accent-primary-container rounded cursor-pointer"
                    />
                    <span>Allow comments</span>
                  </label>
                </div>
              </div>

              {uploadError && (
                <p
                  role="alert"
                  className="text-sm font-medium text-error bg-error-container/70 px-4 py-3 rounded-xl"
                >
                  {uploadError}
                </p>
              )}

              <button
                type="submit"
                disabled={isPublishing || selectedFiles.length === 0 || !caption.trim()}
                className="w-full min-h-12 px-6 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-base font-semibold shadow-md transition-all active:scale-[0.99] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <MaterialIcon
                  name={isPublishing ? "progress_activity" : "check_circle"}
                  filled={!isPublishing}
                  className={`text-xl ${isPublishing ? "animate-spin" : ""}`}
                />
                <span>
                  {isPublishing
                    ? uploadProgressLabel || "Publishing..."
                    : "Publish Live Now"}
                </span>
              </button>
            </form>

            {/* Recent Published Clips */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-on-surface">
                  Published Clips ({recentQuery.data?.length ?? 0})
                </h2>
                <button
                  type="button"
                  onClick={() => void recentQuery.refetch()}
                  className="min-h-10 px-3 rounded-full text-xs font-semibold text-primary-dark hover:bg-surface-container inline-flex items-center gap-1 cursor-pointer"
                >
                  <MaterialIcon name="refresh" className="text-base" />
                  <span>Refresh</span>
                </button>
              </div>

              {recentQuery.isLoading ? (
                <div className="rounded-2xl bg-surface-container-low p-6 text-center text-sm text-on-surface-variant">
                  Loading published clips...
                </div>
              ) : !recentQuery.data || recentQuery.data.length === 0 ? (
                <div className="rounded-2xl bg-surface-container-low border border-surface-container-high p-6 text-center text-sm text-on-surface-variant">
                  No clips published yet. Upload your first reflection above — it
                  goes live immediately.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {recentQuery.data.map((clip) => (
                    <Link
                      key={clip.id}
                      href={clip.clip_path}
                      className="rounded-2xl bg-surface-container-lowest border border-surface-container-high p-3 flex items-center gap-3 hover:bg-surface-container-low transition-colors"
                    >
                      <div className="w-16 h-20 rounded-xl bg-surface-container overflow-hidden shrink-0 flex items-center justify-center">
                        {clip.poster_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={clip.poster_url}
                            alt={clip.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <MaterialIcon
                            name={clip.format === "REEL" ? "movie" : "image"}
                            className="text-2xl text-on-surface-variant"
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary-fixed/60 text-primary-dark">
                            Live
                          </span>
                          <span className="text-[11px] text-on-surface-variant">
                            {clip.format === "REEL"
                              ? formatDuration(clip.duration_seconds)
                              : "Photo Post"}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-on-surface truncate">
                          {clip.title}
                        </p>
                        <p className="text-xs text-on-surface-variant truncate mt-0.5">
                          {clip.category_label} • {clip.views_count} views
                        </p>
                      </div>
                      <MaterialIcon
                        name="chevron_right"
                        className="text-xl text-on-surface-variant shrink-0"
                      />
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </main>
        </>
      )}
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialIcon } from "@/components/common/MaterialIcon";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";
import { VerificationProgressView } from "@/components/moderation";
import { MAX_CLIP_DURATION_SECONDS } from "@/constants/barakah";
import { apiRequest } from "@/lib/apiClient";
import { showErrorToast } from "@/lib/errorToast";

export interface UploadedMediaItem {
  id: string;
  name: string;
  url: string;
  file?: File;
  mediaType: "image" | "video";
  duration?: string;
  rawDurationSeconds?: number;
  trimmedDurationSeconds?: number;
  wasAutoTrimmed?: boolean;
  lowResWarning?: string;
  sizeLabel: string;
}

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB (normalized to crisp 1080p MP4 on upload)

const INSPIRE_TAGS = [
  "#Tafsir",
  "#QuranTadabbur",
  "#MorningAdhkar",
  "#EveningAdhkar",
  "#Patience",
  "#Gratitude",
  "#Dua",
  "#Seerah",
  "#Sunnah",
  "#Tawakkul",
  "#Jummah",
  "#Character",
  "#Family",
  "#SeekingKnowledge",
];

const FALLBACK_TOPIC_SUGGESTIONS = [
  "Quran & Tafsir",
  "Seerah",
  "Fiqh Basics",
  "Tazkiyah (Soul)",
  "Hadith & Sunnah",
  "Duas & Adhkar",
  "Prayer (Salah)",
  "Character (Akhlaq)",
  "Family & Youth",
  "Fasting & Seasons",
  "Islamic Heritage",
  "Modern Identity",
];

type UploadStep = "picker" | "details" | "checking";
type PostFormat = "REEL" | "POST";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "00:00";
  const totalSeconds = Math.round(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SubmitClipForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  // Step navigation: Step 1 ("picker") -> Step 2 ("details")
  const [step, setStep] = useState<UploadStep>("picker");

  // Real user-uploaded media items from device photo gallery / file picker
  const [mediaItems, setMediaItems] = useState<UploadedMediaItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [multiSelectIds, setMultiSelectIds] = useState<string[]>([]);
  const [isMultiSelect, setIsMultiSelect] = useState(false);
  const [isSquareRatio, setIsSquareRatio] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [format, setFormat] = useState<PostFormat>("REEL");
  const [pickerError, setPickerError] = useState<string | null>(null);

  // Step 2: Details & Verification state
  const [caption, setCaption] = useState("");
  const [topics, setTopics] = useState<string[]>(["Quran & Tafsir"]);
  const [isAddingTopic, setIsAddingTopic] = useState(false);
  const [newTopicInput, setNewTopicInput] = useState("");
  const [locationName, setLocationName] = useState("");
  const [isEditingLocation, setIsEditingLocation] = useState(false);

  const [allowTadabbur, setAllowTadabbur] = useState(true);
  const [shareGlobalExplore, setShareGlobalExplore] = useState(true);
  const [aiAudioTranscription, setAiAudioTranscription] = useState(true);
  const [submittedClipId, setSubmittedClipId] = useState<string | null>(null);
  const [uploadProgressNote, setUploadProgressNote] = useState<string | null>(null);

  // Live curated topics from Django `/api/v1/auth/topics` so Topic & Category stays synced with the DB
  const topicsQuery = useQuery({
    queryKey: ["onboarding-topics"],
    queryFn: async () => {
      const res = await apiRequest<{ topics: { id: string; title: string }[] }>(
        "/auth/topics",
        { method: "GET", silentErrorToast: true }
      );
      return res.topics.map((t) => t.title);
    },
    staleTime: 10 * 60 * 1000,
  });

  const availableTopicOptions =
    topicsQuery.data && topicsQuery.data.length > 0
      ? topicsQuery.data
      : FALLBACK_TOPIC_SUGGESTIONS;

  const activeItem =
    mediaItems.find((item) => item.id === selectedId) ?? mediaItems[0] ?? null;

  const processSelectedFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (file) =>
        file.type.startsWith("image/") || file.type.startsWith("video/")
    );

    if (files.length === 0) {
      showErrorToast("Please choose an image or video file from your device.");
      return;
    }

    const oversized = files.find((f) => f.size > MAX_UPLOAD_BYTES);
    if (oversized) {
      showErrorToast("File must be 100 MB or smaller.");
      return;
    }

    setPickerError(null);

    const newItems: UploadedMediaItem[] = files.map((file) => {
      const isVideo = file.type.startsWith("video/");
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const url = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, "") || "Uploaded Media";

      if (isVideo) {
        // Probe real video duration asynchronously and automatically trim any video > 3 minutes (180s)
        const probeVideo = document.createElement("video");
        probeVideo.preload = "metadata";
        probeVideo.src = url;
        probeVideo.onloadedmetadata = () => {
          const rawSeconds = Number.isFinite(probeVideo.duration)
            ? probeVideo.duration
            : 60;
          const exceedsCap = rawSeconds > MAX_CLIP_DURATION_SECONDS;
          const cappedSeconds = Math.min(rawSeconds, MAX_CLIP_DURATION_SECONDS);
          const formatted = formatDurationSeconds(cappedSeconds);
          const vw = probeVideo.videoWidth || 0;
          const vh = probeVideo.videoHeight || 0;
          const lowResWarning =
            vw > 0 && vh > 0 && Math.min(vw, vh) < 480
              ? `Tip: This video is ${vw}×${vh}. Uploading 720p or 1080p looks much sharper in the feed.`
              : undefined;
          setMediaItems((prev) =>
            prev.map((m) =>
              m.id === id
                ? {
                    ...m,
                    duration: formatted,
                    rawDurationSeconds: Math.round(rawSeconds),
                    trimmedDurationSeconds: Math.round(cappedSeconds),
                    wasAutoTrimmed: exceedsCap,
                    lowResWarning,
                  }
                : m
            )
          );
          if (exceedsCap) {
            setPickerError(
              `Video automatically trimmed from ${formatDurationSeconds(
                rawSeconds
              )} to the 03:00 (3-minute) Verinoor maximum.`
            );
          }
        };
      }

      return {
        id,
        name: cleanName,
        url,
        file,
        mediaType: isVideo ? "video" : "image",
        duration: isVideo ? "00:00" : undefined,
        rawDurationSeconds: isVideo ? 60 : undefined,
        trimmedDurationSeconds: isVideo ? 60 : undefined,
        wasAutoTrimmed: false,
        sizeLabel: formatBytes(file.size),
      };
    });

    const newImageItems = newItems.filter((item) => item.mediaType === "image");
    const newHasVideo = newItems.some((item) => item.mediaType === "video");

    setMediaItems((prev) => [...newItems, ...prev]);
    const firstNewId = newItems[0].id;
    setSelectedId(firstNewId);

    if (!newHasVideo && newImageItems.length > 0) {
      // Auto-enable Instagram-style carousel multi-select whenever 2+ images are picked or added
      const existingImages = mediaItems.filter((item) => item.mediaType === "image");
      const shouldEnableCarousel =
        isMultiSelect ||
        newImageItems.length > 1 ||
        existingImages.length > 0;
      if (shouldEnableCarousel) {
        setIsMultiSelect(true);
        setMultiSelectIds((prev) => {
          const validPrev = prev.filter((id) =>
            existingImages.some((img) => img.id === id)
          );
          const merged = Array.from(
            new Set([...validPrev, ...newImageItems.map((img) => img.id)])
          ).slice(0, 10);
          return merged.length > 0 ? merged : [firstNewId];
        });
      } else {
        setMultiSelectIds([firstNewId]);
      }
      setFormat("POST");
    } else {
      setIsMultiSelect(false);
      setMultiSelectIds([firstNewId]);
      setFormat("REEL");
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleSelectGalleryItem = (item: UploadedMediaItem) => {
    setSelectedId(item.id);
    setIsPlaying(false);
    if (isMultiSelect) {
      setMultiSelectIds((prev) =>
        prev.includes(item.id)
          ? prev.length > 1
            ? prev.filter((id) => id !== item.id)
            : prev
          : [...prev, item.id]
      );
    } else {
      setMultiSelectIds([item.id]);
    }
  };

  const handleRemoveItem = (idToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setMediaItems((prev) => {
      const itemToRevoke = prev.find((i) => i.id === idToRemove);
      if (itemToRevoke) {
        URL.revokeObjectURL(itemToRevoke.url);
      }
      const remaining = prev.filter((i) => i.id !== idToRemove);
      if (selectedId === idToRemove) {
        setSelectedId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
    setMultiSelectIds((prev) => prev.filter((id) => id !== idToRemove));
  };

  const handleToggleVideoPlay = () => {
    const videoEl = previewVideoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      videoEl.play().catch(() => {});
      setIsPlaying(true);
    } else {
      videoEl.pause();
      setIsPlaying(false);
    }
  };

  const handleProceedToDetails = () => {
    if (!activeItem) {
      setPickerError(
        "Please upload at least one photo or video from your gallery first."
      );
      galleryInputRef.current?.click();
      return;
    }
    setPickerError(null);
    setStep("details");
  };

  const handleInsertTag = (tag: string) => {
    setCaption((prev) => {
      const trimmed = prev.trim();
      if (trimmed.includes(tag)) return prev;
      return trimmed ? `${trimmed} ${tag}` : tag;
    });
  };

  const handleAddTopic = () => {
    const trimmed = newTopicInput.trim();
    if (trimmed && !topics.includes(trimmed)) {
      setTopics((prev) => [...prev, trimmed]);
    }
    setNewTopicInput("");
    setIsAddingTopic(false);
  };

  const submitClipMutation = useMutation({
    mutationFn: async () => {
      const selectedItems =
        isMultiSelect && multiSelectIds.length > 0
          ? mediaItems.filter((item) => multiSelectIds.includes(item.id))
          : activeItem
            ? [activeItem]
            : [];

      const itemsWithFiles = selectedItems.filter((item) => Boolean(item.file));
      if (itemsWithFiles.length === 0) {
        throw new Error("Please select a photo or video to upload.");
      }

      // If multiple items are selected, ensure they are images (multi-image post)
      const hasVideo = itemsWithFiles.some((i) => i.mediaType === "video");
      const filesToUpload = hasVideo
        ? [itemsWithFiles.find((i) => i.mediaType === "video")!]
        : itemsWithFiles.slice(0, 10);

      const uploadIds: string[] = [];
      try {
        for (let i = 0; i < filesToUpload.length; i += 1) {
          const current = filesToUpload[i];
          setUploadProgressNote(
            filesToUpload.length > 1
              ? `Uploading file ${i + 1} of ${filesToUpload.length}...`
              : "Uploading media securely..."
          );
          const formData = new FormData();
          formData.append("file", current.file!);
          const uploaded = await apiRequest<{
            upload_id: string;
            media_type: "image" | "video";
          }>("/content/upload-media", {
            method: "POST",
            data: formData,
            timeout: 300000,
          });
          uploadIds.push(uploaded.upload_id);
        }
      } catch (uploadError) {
        // Hand back whatever already made it into quarantine. Without this, a
        // carousel that failed on its last image left the earlier files behind
        // as orphans that still counted against the daily file ceiling, so each
        // retry started from a worse position than the one before.
        if (uploadIds.length > 0) {
          try {
            await apiRequest("/content/discard-uploads", {
              method: "POST",
              data: { upload_ids: uploadIds },
            });
          } catch {
            // Best effort only: the server-side purge job is the backstop, and
            // the original upload failure is what the person needs to hear.
          }
        }
        throw uploadError;
      }

      setUploadProgressNote("Starting safety and guideline checks...");
      const resolvedFormat: PostFormat = hasVideo ? "REEL" : "POST";
      return apiRequest<{
        submission_id: string;
        verification_status: string;
        verification_step: string;
        message: string;
      }>("/content/submit", {
        method: "POST",
        data: {
          format: resolvedFormat,
          aspect_ratio: isSquareRatio ? "fit" : "fill",
          caption: caption.trim() || activeItem?.name || "Beneficial reminder",
          upload_ids: uploadIds,
          topics,
          quran_reference: "",
          audio_track: "",
          location_name: locationName.trim(),
          allow_tadabbur: allowTadabbur,
          share_global_explore: shareGlobalExplore,
          ai_audio_transcription: aiAudioTranscription,
        },
      });
    },
    onSuccess: (res) => {
      setUploadProgressNote(null);
      setSubmittedClipId(res.submission_id);
      setStep("checking");
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["home-feed"] });
    },
    onError: (err) => {
      setUploadProgressNote(null);
      showErrorToast(
        err instanceof Error
          ? err.message
          : "Upload failed. Please check your file (<= 100 MB) and connection, then try again."
      );
    },
  });

  const handleResetForNewUpload = () => {
    mediaItems.forEach((item) => URL.revokeObjectURL(item.url));
    setMediaItems([]);
    setSelectedId(null);
    setMultiSelectIds([]);
    setCaption("");
    setLocationName("");
    setSubmittedClipId(null);
    setStep("picker");
  };

  const handleShareSubmit = () => {
    if (submitClipMutation.isPending) return;
    submitClipMutation.mutate();
  };

  // ============================================================================
  // STEP 1: MEDIA PICKER (Stitch Screen ID: 15e8351e778949c597d674b7d12f6280)
  // ============================================================================
  if (step === "picker") {
    return (
      <div className="bg-surface text-on-surface min-h-screen flex flex-col antialiased selection:bg-primary-dark/10">
        {/* Top Fixed Header */}
        <header className="fixed top-0 inset-x-0 z-50 bg-surface/90 backdrop-blur-xl border-b border-surface-container-high/60">
          <div className="h-15 px-3 max-w-120 mx-auto flex items-center justify-between gap-2">
            <button
              aria-label="Cancel or Go Back"
              onClick={() => router.push("/feed")}
              className="w-11 h-11 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer shrink-0"
              type="button"
            >
              <MaterialIcon name="close" className="text-2xl" />
            </button>

            <div className="flex flex-col items-center min-w-0">
              <h1 className="text-base leading-5 font-semibold text-on-surface tracking-tight truncate">
                New Reflection
              </h1>
              <span className="text-[11px] leading-3.5 text-on-surface-variant">
                Step 1 of 2 • Choose media
              </span>
            </div>

            <button
              onClick={handleProceedToDetails}
              disabled={!activeItem}
              className="min-h-10 px-4 flex items-center justify-center gap-1 rounded-full bg-primary-container text-on-primary text-sm leading-5 font-semibold shadow-2xs hover:bg-primary-dark active:scale-95 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              type="button"
            >
              <span>Next</span>
              <MaterialIcon name="arrow_forward" className="text-base" />
            </button>
          </div>
        </header>

        {/* Hidden Native File Picker (Photo Gallery & Files) */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={handleFileInputChange}
        />

        {/* Hidden Camera Capture Input */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*,video/*"
          capture="environment"
          className="hidden"
          onChange={handleFileInputChange}
        />

        {/* Main Content */}
        <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 pb-8 bg-surface">
          <div className="flex flex-col w-full px-4 pt-3 gap-4 select-none">
            {/* Format Selector Pill (Reel Video vs Photo Post) */}
            <div className="w-full bg-surface-container p-1 rounded-full flex items-center gap-1 shadow-2xs">
              {(["REEL", "POST"] as PostFormat[]).map((tab) => {
                const active = format === tab;
                return (
                  <button
                    key={tab}
                    onClick={() => setFormat(tab)}
                    className={`flex-1 min-h-10 py-1.5 rounded-full text-sm leading-5 font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? "bg-surface-container-lowest text-primary-dark shadow-2xs"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                    type="button"
                  >
                    <MaterialIcon
                      name={tab === "REEL" ? "movie" : "photo_library"}
                      className={`text-base ${active ? "text-primary-container" : ""}`}
                    />
                    <span>{tab === "REEL" ? "Reel (Video)" : "Photo Post"}</span>
                  </button>
                );
              })}
            </div>

            {/* Framed Upload Pin / Preview Stage Card */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  processSelectedFiles(e.dataTransfer.files);
                }
              }}
              className={`relative w-full rounded-2xl overflow-hidden transition-all shadow-sm border ${
                activeItem
                  ? "aspect-4/5 max-h-[54vh] bg-black border-surface-container-high"
                  : "min-h-80 bg-surface-container-lowest border-dashed border-primary-container/35"
              } ${
                isDragging ? "ring-2 ring-primary-container bg-primary-fixed/20" : ""
              }`}
            >
              {activeItem ? (
                <div className="w-full h-full relative bg-[#08100D] overflow-hidden">
                  {activeItem.mediaType === "video" ? (
                    <video
                      ref={previewVideoRef}
                      src={activeItem.url}
                      muted={isMuted}
                      loop
                      playsInline
                      onClick={handleToggleVideoPlay}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      onTimeUpdate={(e) => {
                        if (
                          e.currentTarget.currentTime >=
                          MAX_CLIP_DURATION_SECONDS
                        ) {
                          e.currentTarget.currentTime = 0;
                        }
                      }}
                      className={`absolute inset-0 w-full h-full cursor-pointer transition-all duration-200 ${
                        isSquareRatio ? "object-contain" : "object-cover"
                      }`}
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeItem.url}
                      alt={activeItem.name}
                      className={`absolute inset-0 w-full h-full transition-all duration-200 ${
                        isSquareRatio ? "object-contain" : "object-cover"
                      }`}
                    />
                  )}

                  {/* Subtle Gradient Scrim */}
                  <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-black/35 pointer-events-none" />

                  {/* Live Media HUD: Top controls */}
                  <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-auto">
                    <button
                      aria-label={isSquareRatio ? "Switch to Fill framing" : "Switch to Fit framing"}
                      title={isSquareRatio ? "Currently Fit (full video visible) — tap for Fill" : "Currently Fill (edge-to-edge) — tap for Fit"}
                      onClick={() => setIsSquareRatio((prev) => !prev)}
                      className="h-9 px-3 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
                      type="button"
                    >
                      <MaterialIcon name="aspect_ratio" className="text-base text-secondary-container" />
                      <span className="text-xs leading-none font-semibold">
                        {isSquareRatio ? "Fit" : "Fill"}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        aria-label="Upload more from gallery"
                        onClick={() => galleryInputRef.current?.click()}
                        className="h-9 px-3 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center gap-1 active:scale-95 transition-transform cursor-pointer"
                        type="button"
                      >
                        <MaterialIcon name="add_photo_alternate" className="text-base" />
                        <span className="text-xs leading-none font-semibold">
                          Add
                        </span>
                      </button>

                      {activeItem.mediaType === "video" && (
                        <button
                          aria-label={isMuted ? "Unmute preview" : "Mute preview"}
                          onClick={() => setIsMuted((prev) => !prev)}
                          className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                          type="button"
                        >
                          <MaterialIcon
                            name={isMuted ? "volume_off" : "volume_up"}
                            className="text-lg"
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Centered Play Overlay for Video when paused (absolute so it never shifts the video) */}
                  {activeItem.mediaType === "video" && !isPlaying && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                      <button
                        aria-label="Play video"
                        onClick={handleToggleVideoPlay}
                        className="pointer-events-auto w-14 h-14 rounded-full bg-black/55 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                        type="button"
                      >
                        <MaterialIcon
                          name="play_arrow"
                          className="text-white text-3xl ml-0.5"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        />
                      </button>
                    </div>
                  )}

                  {/* Bottom Pinned Media Info Pill */}
                  <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
                    <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-full max-w-[82%]">
                      <span className="w-1.5 h-1.5 rounded-full bg-secondary-container shrink-0" />
                      <span className="text-xs leading-4 text-white font-medium truncate">
                        {activeItem.mediaType === "video"
                          ? `${activeItem.duration ?? "00:00"}${
                              activeItem.wasAutoTrimmed ? " (Trimmed 03:00)" : ""
                            } • ${activeItem.sizeLabel}`
                          : `Photo • ${activeItem.sizeLabel}`}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                /* Clean, Inviting Sanctuary Upload Card Empty State */
                <div
                  onClick={() => galleryInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      galleryInputRef.current?.click();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className="w-full h-full min-h-80 flex flex-col items-center justify-center p-6 text-center gap-4 cursor-pointer hover:bg-surface-container-low/60 transition-colors"
                >
                  <div className="w-16 h-16 rounded-2xl bg-surface-container text-primary-dark flex items-center justify-center shadow-2xs">
                    <MaterialIcon name="cloud_upload" className="text-3xl" />
                  </div>
                  <div className="flex flex-col gap-1.5 max-w-72">
                    <h2 className="text-lg leading-6 font-semibold text-on-surface">
                      Share a beneficial reminder
                    </h2>
                    <p className="text-sm leading-5 text-on-surface-variant">
                      Pick a video clip or photo from your device. Videos are
                      automatically optimized to crisp 1080p HD.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
                    <span className="min-h-12 px-5 rounded-3xl bg-primary-container text-on-primary text-sm leading-5 font-semibold shadow-sm flex items-center gap-2">
                      <MaterialIcon name="photo_library" className="text-lg" />
                      <span>Choose Media</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        cameraInputRef.current?.click();
                      }}
                      className="min-h-12 px-4 rounded-3xl bg-surface-container text-primary-dark text-sm leading-5 font-semibold flex items-center gap-1.5 hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      <MaterialIcon name="photo_camera" className="text-lg" />
                      <span>Camera</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs text-on-surface-variant">
                    <span className="px-2.5 py-1 rounded-full bg-surface-container-low">
                      Up to 100 MB
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-surface-container-low">
                      Max 03:00 Reel
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-surface-container-low">
                      MP4 • MOV • JPG • PNG
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Gentle non-blocking quality tip for low-resolution videos */}
            {activeItem?.lowResWarning && !pickerError && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-surface-container text-primary-dark text-xs leading-4 font-medium flex items-center gap-2">
                <MaterialIcon
                  name="high_quality"
                  className="text-base text-secondary shrink-0"
                />
                <span>{activeItem.lowResWarning}</span>
              </div>
            )}

            {/* Optional validation feedback banner */}
            {pickerError && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-error-container text-on-error-container text-xs leading-4 font-medium flex items-center justify-between gap-2">
                <span>{pickerError}</span>
                <button
                  onClick={() => setPickerError(null)}
                  className="text-base cursor-pointer flex items-center justify-center shrink-0"
                  type="button"
                >
                  <MaterialIcon name="close" className="text-base" />
                </button>
              </div>
            )}

            {/* Selected Media Tray & Quick Actions (shown cleanly once media is picked) */}
            {mediaItems.length > 0 && (
              <section className="bg-surface-container-lowest rounded-2xl p-3 shadow-2xs flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs leading-4 font-semibold text-on-surface">
                    Selected Media ({mediaItems.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setIsMultiSelect((prev) => !prev)}
                      className={`h-8 px-2.5 rounded-full flex items-center gap-1 text-xs font-medium transition-all cursor-pointer ${
                        isMultiSelect
                          ? "bg-primary-container text-on-primary"
                          : "bg-surface-container text-on-surface-variant hover:text-on-surface"
                      }`}
                      type="button"
                    >
                      <MaterialIcon name="filter_none" className="text-sm" />
                      <span>Multi</span>
                    </button>
                    <button
                      aria-label="Open Camera"
                      onClick={() => cameraInputRef.current?.click()}
                      className="w-8 h-8 rounded-full bg-surface-container text-primary-dark flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                      type="button"
                    >
                      <MaterialIcon name="photo_camera" className="text-base" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <button
                    onClick={() => galleryInputRef.current?.click()}
                    className="aspect-square bg-surface-container hover:bg-surface-container-high text-primary-dark rounded-xl flex flex-col items-center justify-center gap-1 p-1.5 transition-colors cursor-pointer border border-dashed border-primary-dark/30"
                    type="button"
                  >
                    <MaterialIcon name="add" className="text-xl" />
                    <span className="text-[11px] leading-3 font-semibold text-center">
                      Add
                    </span>
                  </button>

                  {mediaItems.map((item) => {
                    const isSelected = isMultiSelect
                      ? multiSelectIds.includes(item.id)
                      : activeItem?.id === item.id;

                    return (
                      <div
                        key={item.id}
                        onClick={() => handleSelectGalleryItem(item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelectGalleryItem(item);
                          }
                        }}
                        className={`group relative aspect-square bg-surface-container-high overflow-hidden cursor-pointer rounded-xl ${
                          isSelected
                            ? "ring-2 ring-primary-container"
                            : ""
                        }`}
                        role="button"
                        tabIndex={0}
                      >
                        {item.mediaType === "video" ? (
                          <video
                            src={item.url}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.url}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        )}

                        <button
                          aria-label={`Remove ${item.name}`}
                          onClick={(e) => handleRemoveItem(item.id, e)}
                          className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                          type="button"
                        >
                          <MaterialIcon name="close" className="text-xs" />
                        </button>

                        {isSelected && (
                          <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary-container text-on-primary flex items-center justify-center shadow-2xs">
                            <MaterialIcon name="check" className="text-xs font-bold" />
                          </div>
                        )}

                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[10px] leading-none font-medium">
                          {item.mediaType === "video"
                            ? (item.duration ?? "00:00")
                            : "Photo"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Primary Continue CTA + Calming Guidance */}
            <div className="flex flex-col gap-2 pt-1">
              {activeItem && (
                <button
                  onClick={handleProceedToDetails}
                  className="w-full min-h-12 py-3 px-6 rounded-3xl bg-primary-container text-on-primary text-base leading-6 font-semibold shadow-sm hover:bg-primary-dark active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  type="button"
                >
                  <span>Continue to Details</span>
                  <MaterialIcon name="arrow_forward" className="text-lg" />
                </button>
              )}
              <p className="text-center text-xs leading-4.5 text-on-surface-variant">
                Share knowledge with sincerity and adab (proper manner).
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ============================================================================
  // STEP 3: LIVE VERIFICATION PROGRESS (R-2 / R-3)
  // ============================================================================
  if (step === "checking" && submittedClipId) {
    return (
      <div className="bg-surface text-on-surface min-h-screen flex flex-col antialiased">
        <header className="fixed top-0 inset-x-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.03)]">
          <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between">
            <button
              aria-label="Go to Profile"
              onClick={() => router.push("/profile")}
              className="w-12 h-12 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              type="button"
            >
              <MaterialIcon name="close" className="text-2xl" />
            </button>
            <h1 className="text-lg leading-6 font-semibold text-on-surface tracking-tight truncate px-2">
              Upload Verification
            </h1>
            <div className="w-12" />
          </div>
        </header>

        <main className="flex-1 w-full max-w-120 mx-auto pt-20 pb-12 px-4">
          <VerificationProgressView
            submissionId={submittedClipId}
            initialTitle={caption.trim() || activeItem?.name || "Your upload"}
            onUploadAnother={handleResetForNewUpload}
          />
        </main>
      </div>
    );
  }

  // ============================================================================
  // STEP 2: DETAILS & VERIFICATION (Stitch Screen ID: 37b9a7f2aca047798db40c903ad76d74)
  // ============================================================================
  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col antialiased selection:bg-primary-dark/10">
      {/* Top Fixed Header */}
      <header className="fixed top-0 inset-x-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.03)]">
        <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              aria-label="Cancel or Go Back"
              onClick={() => setStep("picker")}
              className="w-12 h-12 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              type="button"
            >
              <MaterialIcon name="close" className="text-2xl" />
            </button>
          </div>
          <div className="flex-1 text-center">
            <h1 className="text-lg leading-6 font-semibold text-on-surface tracking-tight truncate px-2">
              New Post Details
            </h1>
          </div>
          <div className="flex items-center justify-end gap-1">
            <button
              onClick={handleShareSubmit}
              disabled={submitClipMutation.isPending}
              className="min-h-10 px-4 flex items-center justify-center rounded-full bg-primary-container text-on-primary text-sm leading-5 font-semibold shadow-2xs hover:bg-primary-dark transition-colors cursor-pointer disabled:opacity-50"
              type="button"
            >
              <span>Share</span>
            </button>
            <UserAvatarButton variant="light" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative w-full max-w-120 mx-auto pt-16 bg-surface">
        <div className="flex flex-col w-full pb-10">
          {/* Content Container with serene Islamic aesthetic & spacing */}
          <div className="flex flex-col px-5 gap-6">
            {/* Top Media Preview & Reflection Caption Card */}
            <div className="bg-surface-container-lowest rounded-xl p-4 shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] flex flex-col gap-4">
              <div className="flex gap-4 items-start">
                {/* Real Uploaded Picture or Video Thumbnail Card with badge */}
                <div className="relative w-24 h-32 rounded-lg overflow-hidden shrink-0 bg-surface-container-high shadow-2xs flex items-center justify-center">
                  {activeItem ? (
                    activeItem.mediaType === "video" ? (
                      <video
                        src={activeItem.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        alt={activeItem.name}
                        className="w-full h-full object-cover"
                        src={activeItem.url}
                      />
                    )
                  ) : (
                    <div className="flex flex-col items-center justify-center text-primary-dark p-2 text-center">
                      <MaterialIcon name="link" className="text-2xl" />
                      <span className="text-[10px] leading-3.5 font-medium mt-1">
                        Lecture URL
                      </span>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-linear-to-t from-primary-dark/80 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-surface-container-lowest/90 backdrop-blur-md flex items-center gap-1 shadow-2xs">
                    <MaterialIcon name={activeItem?.mediaType === "image"
                        ? "image"
                        : "play_arrow"} className="text-[13px] text-primary-dark"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                     />
                    <span className="text-[10px] leading-3.5 text-primary-dark font-semibold tracking-tight">
                      {activeItem
                        ? activeItem.mediaType === "video"
                          ? (activeItem.duration ?? "00:00")
                          : "Photo"
                        : "Link"}
                    </span>
                  </div>
                  <button
                    aria-label="Edit selected media"
                    onClick={() => setStep("picker")}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-surface-container-lowest/80 backdrop-blur-md flex items-center justify-center text-on-surface-variant hover:text-primary-dark transition-colors cursor-pointer"
                    type="button"
                  >
                    <MaterialIcon name="edit" className="text-sm" />
                  </button>
                </div>

                {/* Reflection Caption Area */}
                <div className="flex-1 min-w-0 flex flex-col">
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value.slice(0, 1000))}
                    className="w-full bg-transparent resize-none border-0 p-0 text-on-surface placeholder:text-outline/60 text-sm leading-relaxed focus:outline-none focus:ring-0"
                    placeholder="Write a reflection or caption... (ayah, context, or reminder of barakah)"
                    rows={4}
                  />
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[11px] leading-3.5 font-medium text-outline">
                      {caption.length}/1000
                    </span>
                    <button
                      aria-label="Add emoji"
                      onClick={() =>
                        setCaption((prev) => `${prev} 🤲`.slice(0, 1000))
                      }
                      className="p-1 rounded-full text-on-surface-variant hover:text-primary-dark transition-colors cursor-pointer"
                      type="button"
                    >
                      <MaterialIcon name="sentiment_satisfied" className="text-xl" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Helpful Prompt Chips */}
              <div className="flex items-center gap-1 overflow-x-auto py-0.5">
                <span className="text-[11px] leading-3.5 font-medium text-outline shrink-0 mr-1 flex items-center gap-1">
                  <MaterialIcon name="auto_awesome" className="text-[15px] text-secondary" />
                  Inspire:
                </span>
                {INSPIRE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => handleInsertTag(tag)}
                    className="px-3 py-1 rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-high transition-colors text-[11px] leading-3.5 font-medium shrink-0 cursor-pointer"
                    type="button"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Automated Verification Callout */}
            <div className="bg-surface-container-low rounded-xl p-4 shadow-2xs flex gap-4 items-start">
              <div className="w-9 h-9 rounded-full bg-primary-fixed flex items-center justify-center shrink-0 text-primary-dark">
                <MaterialIcon name="verified_user" className="text-xl"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                 />
              </div>
              <div className="flex-1 flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm leading-5 font-semibold text-primary-dark">
                    Automated Sacred Verification
                  </h2>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary-dark/10 text-primary-dark text-[10px] leading-3.5 font-medium">
                    ~2 mins
                  </span>
                </div>
                <p className="text-[13px] leading-normal text-on-surface-variant">
                  Our mindful AI checks clips for authentic sacred text
                  citations, sound audio ethics, and scholarly respect before
                  circulating widely on Explore.
                </p>
              </div>
            </div>

            {/* Sacred Attributes & Metadata Stack */}
            <div className="bg-surface-container-lowest rounded-xl shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] overflow-hidden">
              {/* Section Header */}
              <div className="px-4 pt-4 pb-1">
                <span className="text-[11px] leading-3.5 font-medium text-outline uppercase tracking-wider">
                  Islamic Context &amp; References
                </span>
              </div>

              {/* Item 1: Topic & Category (live curated Barakah topics + custom add) */}
              <div className="flex flex-col gap-3 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary-dark shrink-0">
                    <MaterialIcon name="category" className="text-xl" />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-sm leading-5 font-semibold text-on-surface">
                      Topic &amp; Category
                    </span>
                    <span className="text-xs leading-4 text-on-surface-variant">
                      Tap to select one or more topics for this upload
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from(new Set([...topics, ...availableTopicOptions])).map(
                    (topicLabel) => {
                      const selected = topics.includes(topicLabel);
                      return (
                        <button
                          key={topicLabel}
                          type="button"
                          onClick={() =>
                            setTopics((prev) =>
                              prev.includes(topicLabel)
                                ? prev.length > 1
                                  ? prev.filter((item) => item !== topicLabel)
                                  : prev
                                : [...prev, topicLabel]
                            )
                          }
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs leading-4 font-medium transition-colors cursor-pointer ${
                            selected
                              ? "bg-primary-container text-on-primary shadow-2xs"
                              : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                          }`}
                        >
                          {selected && (
                            <MaterialIcon name="check" className="text-xs" />
                          )}
                          <span>{topicLabel}</span>
                        </button>
                      );
                    }
                  )}

                  {isAddingTopic ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container">
                      <input
                        type="text"
                        value={newTopicInput}
                        onChange={(e) => setNewTopicInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTopic();
                          }
                        }}
                        placeholder="Custom topic..."
                        className="bg-transparent text-xs leading-4 text-on-surface focus:outline-none w-28"
                        autoFocus
                      />
                      <button
                        onClick={handleAddTopic}
                        className="text-xs leading-4 font-semibold text-primary-dark cursor-pointer"
                        type="button"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setIsAddingTopic(true)}
                      className="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-full bg-surface-container-low border border-primary-dark/20 text-primary-dark text-xs leading-4 font-semibold hover:bg-surface-container transition-colors cursor-pointer"
                      type="button"
                    >
                      <MaterialIcon name="add" className="text-sm" />
                      <span>Custom</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Item 2: Location / Gathering (Optional) */}
              <div
                onClick={() => setIsEditingLocation(true)}
                className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-container-low/50 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary-dark shrink-0">
                    <MaterialIcon name="location_on" className="text-xl" />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-xs leading-4 font-medium text-on-surface truncate">
                      Location / Gathering
                    </span>
                    {isEditingLocation ? (
                      <input
                        type="text"
                        value={locationName}
                        onChange={(e) => setLocationName(e.target.value)}
                        onBlur={() => setIsEditingLocation(false)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") setIsEditingLocation(false);
                        }}
                        placeholder="Add Masjid, study circle, or city"
                        className="mt-0.5 bg-surface-container px-2 py-0.5 rounded-xs text-[13px] leading-4.5 text-on-surface focus:outline-none"
                        autoFocus
                      />
                    ) : (
                      <span className="text-[13px] leading-4.5 text-outline truncate mt-0.5">
                        {locationName || "Add Masjid, study circle, or city"}
                      </span>
                    )}
                  </div>
                </div>
                <MaterialIcon name="chevron_right" className="text-outline group-hover:text-primary-dark transition-colors text-xl" />
              </div>
            </div>

            {/* Audience & Reflection Settings */}
            <div className="bg-surface-container-lowest rounded-xl p-4 shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] leading-3.5 font-medium text-outline uppercase tracking-wider">
                  Mindful Feed Preferences
                </span>
              </div>

              {/* Community Discussion Toggle */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary-dark shrink-0">
                    <MaterialIcon name="forum" className="text-[19px]" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs leading-4 font-medium text-on-surface">
                      Allow Community Tadabbur
                    </span>
                    <span className="text-[13px] leading-4.5 text-on-surface-variant">
                      Invites brotherly &amp; sisterly reflections
                    </span>
                  </div>
                </div>
                <button
                  aria-checked={allowTadabbur}
                  onClick={() => setAllowTadabbur((prev) => !prev)}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-200 ease-in-out shrink-0 ${
                    allowTadabbur ? "bg-primary-dark" : "bg-outline-variant"
                  }`}
                  role="switch"
                  type="button"
                >
                  <span
                    className={`w-4 h-4 bg-on-primary rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${
                      allowTadabbur ? "translate-x-6" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Share to Public Explore Feed Toggle */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary-dark shrink-0">
                    <MaterialIcon name="explore" className="text-[19px]" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs leading-4 font-medium text-on-surface">
                      Share to Global Explore
                    </span>
                    <span className="text-[13px] leading-4.5 text-on-surface-variant">
                      Clip will circulate to mindful seekers
                    </span>
                  </div>
                </div>
                <button
                  aria-checked={shareGlobalExplore}
                  onClick={() => setShareGlobalExplore((prev) => !prev)}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-200 ease-in-out shrink-0 ${
                    shareGlobalExplore
                      ? "bg-primary-dark"
                      : "bg-outline-variant"
                  }`}
                  role="switch"
                  type="button"
                >
                  <span
                    className={`w-4 h-4 bg-on-primary rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${
                      shareGlobalExplore ? "translate-x-6" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Scholarly Attribution AI Note */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-secondary shrink-0">
                    <MaterialIcon name="auto_stories" className="text-[19px]" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs leading-4 font-medium text-on-surface">
                      AI Audio Transcription
                    </span>
                    <span className="text-[13px] leading-4.5 text-on-surface-variant">
                      Generates verified English &amp; Arabic subtitles
                    </span>
                  </div>
                </div>
                <button
                  aria-checked={aiAudioTranscription}
                  onClick={() => setAiAudioTranscription((prev) => !prev)}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-200 ease-in-out shrink-0 ${
                    aiAudioTranscription
                      ? "bg-primary-dark"
                      : "bg-outline-variant"
                  }`}
                  role="switch"
                  type="button"
                >
                  <span
                    className={`w-4 h-4 bg-on-primary rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${
                      aiAudioTranscription ? "translate-x-6" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Final Submission & Intention Anchor */}
            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={handleShareSubmit}
                disabled={submitClipMutation.isPending}
                className="w-full h-13 py-3 px-6 rounded-full bg-primary-dark text-on-primary text-sm leading-5 font-semibold shadow-md hover:bg-primary-container active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                type="button"
              >
                <MaterialIcon
                  name={
                    submitClipMutation.isPending ? "progress_activity" : "send"
                  }
                  className={`text-xl ${
                    submitClipMutation.isPending ? "animate-spin" : ""
                  }`}
                  style={{ fontVariationSettings: "'FILL' 1" }}
                />
                <span>
                  {submitClipMutation.isPending
                    ? uploadProgressNote || "Uploading & Submitting..."
                    : "Share to Verinoor"}
                </span>
              </button>
              <div className="flex items-center justify-center gap-1.5 text-center text-outline">
                <MaterialIcon name="lock" className="text-sm" />
                <span className="text-[11px] leading-3.5 font-medium">
                  Checked privately before publishing on Verinoor
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

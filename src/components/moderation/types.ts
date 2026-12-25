export interface ProgressStep {
  key: string;
  label: string;
  description: string;
  state: "done" | "active" | "pending" | "error";
  median_seconds: number;
}

export interface StrikeNotice {
  given: boolean;
  active_strikes: number;
  expires_at: string;
  notice: string;
}

export interface RejectionFeedback {
  code: string;
  final: boolean;
  headline: string;
  part: string;
  part_label: string;
  media_index?: number | null;
  at_ms?: number | null;
  at_label?: string;
  note?: string;
  fix: string;
  guideline_url: string;
  strike?: StrikeNotice | null;
  can_appeal: boolean;
  appeal_status?: string | null;
  preview_url?: string;
}

export interface SubmissionStatusResponse {
  id: string;
  title: string;
  caption: string;
  format: string;
  status:
    | "PROCESSING"
    | "APPROVED"
    | "AUTO_REJECTED"
    | "NEEDS_REVIEW"
    | "HIDDEN_PENDING_REVIEW"
    | "REJECTED"
    | "REMOVED"
    | "DRAFT"
    | "PENDING_VERIFICATION";
  step: string;
  steps: ProgressStep[];
  step_started_at?: string | null;
  eta_seconds: number;
  is_image_post: boolean;
  media_count: number;
  thumbnail_url: string;
  media_urls: string[];
  public_url: string;
  rejection?: RejectionFeedback | null;
  created_at_iso: string;
}

export interface SubmissionSummaryItem {
  id: string;
  title: string;
  format: string;
  status: string;
  status_label: string;
  step: string;
  thumbnail_url: string;
  rejection_code: string;
  rejection_final: boolean;
  created_at_iso: string;
}

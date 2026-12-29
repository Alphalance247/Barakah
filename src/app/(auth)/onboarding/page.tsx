import { redirect } from "next/navigation";

/**
 * Legacy `/onboarding` route: topic personalization is no longer a blocking upfront step.
 * Users land directly in `/feed` and are invited to pick topics via an in-feed pop-up sheet
 * once they start scrolling.
 */
export default function OnboardingInterestsPage() {
  redirect("/feed");
}

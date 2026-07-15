import { createFileRoute, redirect } from "@tanstack/react-router";

// Legacy route — settings now lives inline inside the main tab shell so the
// bottom navigation stays visible. Any old /settings link redirects home.
export const Route = createFileRoute("/settings")({
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
  component: () => null,
});

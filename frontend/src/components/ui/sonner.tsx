import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useAppliedTheme } from "@/lib/theme"
import { useMedia } from "@/lib/use-media"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// On phones toasts sit at the top, clear of the buttons they confirm.
// Follows the workspace theme (lib/theme.ts); marketing pages always get the light toast.
const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useAppliedTheme()
  const phone = useMedia("(max-width: 639px)")
  return (
    <Sonner
      theme={theme}
      position={phone ? "top-center" : "bottom-right"}
      duration={2800}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          fontFamily: "inherit",
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
